import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateKeyframes, applyEasing, sampleSpeedGraph } from './keyframeEvaluator';
import { evaluateExpression, validateExpressionSyntax } from './expressionSandbox';
import { ALL_EFFECT_PRESETS, BASE_EFFECTS, EFFECT_CATEGORIES } from './effectsCatalog';
import { createSampleStudioProject, migrateAndParseProjectFile, serializeProjectFile } from './projectMigration';
import { detectBeatTimes, extractWaveformPeaks } from './audioBeatDetector';
import { computeMagicTouchMask } from './segmentation';
import {
  computeRenderPhaseSteps,
  createInitialExportProgress,
  formatClockSeconds,
} from './exportProgressUtils';
import {
  mapExternalEffectNameToBaseId,
  parseXmlToEffectStackAndKeyframes,
  parseXmlToProject,
} from './xmlImporter';
import {
  beginHistoryTransaction,
  cancelHistoryTransaction,
  commitHistoryTransaction,
  createHistoryState,
  formatPropertyLabel,
  jumpToHistoryTarget,
  recordHistoryEntry,
  redoHistory,
  undoHistory,
} from './historyManager';

test('keyframe evaluator interpolates linear, step, and loop modes accurately', () => {
  const kfs = [
    { id: 'k1', time: 0, value: 0, easing: 'linear' as const },
    { id: 'k2', time: 2, value: 100, easing: 'linear' as const },
  ];

  assert.equal(evaluateKeyframes(kfs, 1, 0), 50);
  assert.equal(evaluateKeyframes(kfs, 3, 0, 'loop'), 50);
  assert.equal(evaluateKeyframes(kfs, 3, 0, 'pingPong'), 50);
  assert.equal(evaluateKeyframes(kfs, 3, 0, 'offset'), 150);

  const stepKfs = [
    { id: 's1', time: 0, value: 10, easing: 'step' as const },
    { id: 's2', time: 2, value: 90, easing: 'linear' as const },
  ];
  assert.equal(evaluateKeyframes(stepKfs, 1.5, 0), 10);
  assert.equal(evaluateKeyframes(stepKfs, 2, 0), 90);
});

test('easing curves return bounded endpoints and speed graph samples cleanly', () => {
  assert.equal(applyEasing(0, 'overshoot'), 0);
  assert.equal(Math.round(applyEasing(1, 'bounce')), 1);
  assert.equal(Math.round(applyEasing(1, 'elastic')), 1);

  const samples = sampleSpeedGraph(
    [
      { id: 'a', time: 0, value: 0, easing: 'easeInOut' },
      { id: 'b', time: 2, value: 200, easing: 'linear' },
    ],
    0,
    2,
    16
  );
  assert.equal(samples.length, 17);
  assert.ok(samples[8].speed > samples[0].speed);
});

test('expression sandbox evaluates helpers and blocks unsafe globals', () => {
  const ctx = {
    time: 1.5,
    value: 10,
    index: 0,
    duration: 6,
    fps: 30,
    thisLayer: {
      name: 'Test',
      index: 0,
      inTime: 0,
      outTime: 6,
      opacity: 100,
      rotation: 0,
      x: 540,
      y: 960,
      scaleX: 1,
      scaleY: 1,
    },
  };

  const linearRes = evaluateExpression('linear(time, 0, 3, 0, 100)', ctx);
  assert.equal(linearRes.error, null);
  assert.equal(linearRes.value, 50);

  const wiggleRes = evaluateExpression('wiggle(2, 15)', ctx);
  assert.equal(wiggleRes.error, null);
  assert.ok(wiggleRes.value >= -5 && wiggleRes.value <= 25);

  const unsafeRes = evaluateExpression('window.location.href', ctx);
  assert.ok(unsafeRes.error !== null);
  assert.ok(validateExpressionSyntax('Math.sin(time *') !== null);
});

test('effects catalog provides 60+ base GLSL effects and 600+ named presets', () => {
  assert.ok(BASE_EFFECTS.length >= 60, `Expected >= 60 base effects, got ${BASE_EFFECTS.length}`);
  assert.ok(ALL_EFFECT_PRESETS.length >= 600, `Expected >= 600 presets, got ${ALL_EFFECT_PRESETS.length}`);
  assert.equal(EFFECT_CATEGORIES.length, 10);
});

test('project export and version migration preserves layers and compositions', () => {
  const sample = createSampleStudioProject();
  const json = serializeProjectFile(sample);
  const restored = migrateAndParseProjectFile(json);
  assert.equal(restored.name, sample.name);
  assert.equal(restored.compositions[0].layers.length, sample.compositions[0].layers.length);
  assert.equal(restored.schemaVersion, sample.schemaVersion);
});

test('beat detector and Magic Touch segmentation produce expected outputs', () => {
  const sr = 4000;
  const audio = new Float32Array(sr * 2);
  // Impulse beats at 0.5s and 1.2s
  for (let i = 0; i < 200; i++) {
    audio[Math.floor(sr * 0.5) + i] = 0.9;
    audio[Math.floor(sr * 1.2) + i] = 0.85;
  }
  const peaks = extractWaveformPeaks(audio, 40);
  assert.equal(peaks.length, 40);
  const beats = detectBeatTimes(audio, sr, 1.4, 0.25);
  assert.ok(beats.length >= 2);

  // 16x16 white subject on black background
  const rgba = new Uint8ClampedArray(16 * 16 * 4);
  for (let y = 4; y < 12; y++) {
    for (let x = 4; x < 12; x++) {
      const idx = (y * 16 + x) * 4;
      rgba[idx] = 240;
      rgba[idx + 1] = 240;
      rgba[idx + 2] = 240;
      rgba[idx + 3] = 255;
    }
  }
  const mask = computeMagicTouchMask(16, 16, rgba, [{ x: 0.5, y: 0.5, mode: 'add', radius: 0.1 }]);
  assert.ok(mask[8 * 16 + 8] > 200);
  assert.equal(mask[0], 0);
});

test('export progress indicator helpers track MP4 phases and format durations cleanly', () => {
  assert.equal(formatClockSeconds(0), '00:00');
  assert.equal(formatClockSeconds(65.4), '01:05');

  const init = createInitialExportProgress({
    format: 'mp4',
    width: 1080,
    height: 1920,
    fps: 30,
    totalFrames: 180,
    audioCodec: 'aac',
  });
  assert.equal(init.phase, 'prepare');
  assert.equal(init.stage, 'Preparing MP4 encoder');
  assert.equal(init.totalFrames, 180);
  assert.ok(init.codecLabel.includes('H.264'));

  const videoSteps = computeRenderPhaseSteps('video', 'mp4', true);
  assert.equal(videoSteps.length, 4);
  assert.equal(videoSteps[0].status, 'done');
  assert.equal(videoSteps[1].status, 'active');
  assert.equal(videoSteps[2].status, 'pending');
  assert.equal(videoSteps[3].status, 'pending');

  const muxStepsNoAudio = computeRenderPhaseSteps('mux', 'mp4', false);
  assert.equal(muxStepsNoAudio.length, 3);
  assert.equal(muxStepsNoAudio[0].status, 'done');
  assert.equal(muxStepsNoAudio[1].status, 'done');
  assert.equal(muxStepsNoAudio[2].status, 'active');
});

test('AE and Boris FX Sapphire effects exist in catalog and presets', () => {
  const expectedIds = [
    's_sharpen',
    'ae_unsharp_mask',
    's_blur_mo_curves',
    's_shake',
    's_glow',
    'cc_light_sweep',
    'cc_toner',
  ];
  for (const id of expectedIds) {
    assert.ok(
      BASE_EFFECTS.some((e) => e.id === id),
      `Missing AE/Sapphire effect: ${id}`
    );
    assert.ok(
      ALL_EFFECT_PRESETS.some((p) => p.baseEffectId === id),
      `Missing presets for ${id}`
    );
  }
  assert.equal(mapExternalEffectNameToBaseId('S_Sharpen'), 's_sharpen');
  assert.equal(mapExternalEffectNameToBaseId('ADBE Unsharp Mask2'), 'ae_unsharp_mask');
  assert.equal(mapExternalEffectNameToBaseId('com.alightcreative.effects.blurmocurves'), 's_blur_mo_curves');
  assert.equal(mapExternalEffectNameToBaseId('CC Light Sweep'), 'cc_light_sweep');
});

test('XML importer parses Alight Motion <scene>, <xmeml>, and preset XMLs accurately', () => {
  const amXml = `<?xml version="1.0" encoding="utf-8"?>
  <scene title="AM Velocity Edit" width="1080" height="1920" fps="60" totalTime="4000" bgcolor="#FF07070A">
    <text label="Hero Caption" startTime="0" endTime="4000" size="84" color="#FFFFFFFF">
      <content>CRISP SHARPEN</content>
      <transform>
        <property name="location" type="vec2">
          <kf t="0" v="540,960" e="easeOut" />
          <kf t="2000" v="540,880" e="linear" />
        </property>
      </transform>
      <effect id="S_Sharpen" label="S_Sharpen Crisp" amount="2.4" radius="1.9" threshold="0.02" />
      <effect id="com.alightcreative.effects.blurmocurves">
        <property name="zDist" value="1.35" />
      </effect>
    </text>
    <shape label="Neon Frame" s="rect" startTime="500" endTime="4000" width="500" height="500">
      <fill color="#FF7C5CFF" />
      <effect id="S_Shake" amplitude="0.03" frequency="14" />
    </shape>
  </scene>`;

  const proj = parseXmlToProject(amXml);
  assert.equal(proj.name, 'AM Velocity Edit');
  assert.equal(proj.compositions[0].fps, 60);
  assert.equal(proj.compositions[0].duration, 4);
  assert.equal(proj.compositions[0].layers.length, 2);
  const textLayer = proj.compositions[0].layers[0];
  assert.equal(textLayer.type, 'text');
  assert.equal(textLayer.text?.content, 'CRISP SHARPEN');
  assert.equal(textLayer.effects.length, 2);
  assert.equal(textLayer.effects[0].baseEffectId, 's_sharpen');
  assert.equal(textLayer.effects[0].params.amount, 2.4);
  assert.equal(textLayer.effects[1].baseEffectId, 's_blur_mo_curves');
  assert.equal(textLayer.effects[1].params.zDist, 1.35);
  assert.equal(textLayer.keyframes['transform.y'].length, 2);
  assert.equal(textLayer.keyframes['transform.y'][1].time, 2);

  const xmeml = `<xmeml version="5"><sequence><name>Premiere Cut</name><width>1920</width><height>1080</height><timebase>30</timebase><duration>180</duration><media><video><track><clipitem><name>Shot 01</name><start>0</start><end>90</end><filter><effect><name>S_Sharpen</name><parameter><name>amount</name><value>2.1</value></parameter></effect></filter></clipitem></track></video></media></sequence></xmeml>`;
  const premProj = parseXmlToProject(xmeml);
  assert.equal(premProj.name, 'Premiere Cut');
  assert.equal(premProj.compositions[0].width, 1920);
  assert.equal(premProj.compositions[0].layers[0].effects[0].baseEffectId, 's_sharpen');
  assert.equal(premProj.compositions[0].layers[0].effects[0].params.amount, 2.1);

  const stack = parseXmlToEffectStackAndKeyframes(amXml);
  assert.equal(stack.effects.length, 3);
  assert.equal(stack.effects[2].baseEffectId, 's_shake');
  assert.ok(stack.keyframes['transform.x'].length >= 2);

  assert.throws(() => parseXmlToProject('not xml at all'), /Invalid XML/);
});

test('global history manager tracks labeled keyframe/effect edits, coalesces rapid sliders, and skips no-op transactions', () => {
  interface MockState {
    amount: number;
    keyframes: number[];
  }
  const clone = (s: MockState): MockState => ({ amount: s.amount, keyframes: [...s.keyframes] });
  const isEqual = (a: MockState, b: MockState) =>
    a.amount === b.amount &&
    a.keyframes.length === b.keyframes.length &&
    a.keyframes.every((v, i) => v === b.keyframes[i]);

  assert.equal(formatPropertyLabel('transform.x'), 'Position X');
  assert.equal(formatPropertyLabel('opacity'), 'Opacity');

  let hist = createHistoryState<MockState>(50);
  let current: MockState = { amount: 1.0, keyframes: [] };

  // Rapid slider adjustments with same coalesceKey collapse into one undo step preserving initial snapshot
  hist = recordHistoryEntry(hist, clone(current), 'Adjust S_Sharpen · Amount', 'effect', {
    coalesceKey: 'eff1:amount',
    coalesceWindowMs: 900,
    now: 1000,
  });
  current = { amount: 1.4, keyframes: [] };

  hist = recordHistoryEntry(hist, clone(current), 'Adjust S_Sharpen · Amount', 'effect', {
    coalesceKey: 'eff1:amount',
    coalesceWindowMs: 900,
    now: 1200,
  });
  current = { amount: 2.2, keyframes: [] };

  assert.equal(hist.past.length, 1);
  assert.equal(hist.past[0].category, 'effect');
  assert.equal(hist.past[0].snapshot.amount, 1.0);

  // Exceeding coalesce window starts a new entry
  hist = recordHistoryEntry(hist, clone(current), 'Add Keyframe @ 0.50s', 'keyframe', {
    coalesceKey: 'kf:posX',
    coalesceWindowMs: 900,
    now: 2500,
  });
  current = { amount: 2.2, keyframes: [0.5] };
  assert.equal(hist.past.length, 2);
  assert.equal(hist.past[1].category, 'keyframe');

  // No-op transaction skips committing
  hist = beginHistoryTransaction(hist, clone(current), 'Drag Bezier Handle', 'keyframe', 3000);
  hist = commitHistoryTransaction(hist, clone(current), isEqual, 3200);
  assert.equal(hist.past.length, 2);
  assert.equal(hist.activeTransaction, null);

  // Real transaction commits one entry
  hist = beginHistoryTransaction(hist, clone(current), 'Drag Bezier Handle', 'keyframe', 3300);
  current = { amount: 2.2, keyframes: [0.5, 1.25] };
  hist = commitHistoryTransaction(hist, clone(current), isEqual, 3500);
  assert.equal(hist.past.length, 3);
  assert.equal(hist.past[2].label, 'Drag Bezier Handle');

  // Cancel transaction restores snapshot
  hist = beginHistoryTransaction(hist, clone(current), 'Temp Drag', 'layer', 3600);
  const cancelled = cancelHistoryTransaction(hist);
  hist = cancelled.state;
  assert.deepEqual(cancelled.restored, current);
  assert.equal(hist.activeTransaction, null);

  // Undo & Redo step-by-step
  const u1 = undoHistory(hist, current, clone, 4000);
  assert.ok(u1.restored);
  hist = u1.state;
  current = u1.restored;
  assert.deepEqual(current.keyframes, [0.5]);
  assert.equal(hist.future.length, 1);

  const r1 = redoHistory(hist, current, clone, 4100);
  assert.ok(r1.restored);
  hist = r1.state;
  current = r1.restored;
  assert.deepEqual(current.keyframes, [0.5, 1.25]);
  assert.equal(hist.future.length, 0);

  // Multi-step jump back to index 0 (before any edits), then jump forward to latest future
  const jumpBack = jumpToHistoryTarget(hist, 'past', 0, current, clone, 4200);
  assert.ok(jumpBack.restored);
  hist = jumpBack.state;
  current = jumpBack.restored;
  assert.equal(current.amount, 1.0);
  assert.deepEqual(current.keyframes, []);
  assert.equal(hist.past.length, 0);
  assert.equal(hist.future.length, 3);

  const jumpForward = jumpToHistoryTarget(hist, 'future', 2, current, clone, 4300);
  assert.ok(jumpForward.restored);
  hist = jumpForward.state;
  current = jumpForward.restored;
  assert.equal(current.amount, 2.2);
  assert.deepEqual(current.keyframes, [0.5, 1.25]);
  assert.equal(hist.past.length, 3);
  assert.equal(hist.future.length, 0);
});
