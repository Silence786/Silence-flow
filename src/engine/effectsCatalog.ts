import { BaseEffectDef, EffectCategory, EffectPreset } from '../types/editor';

export const EFFECT_CATEGORIES: EffectCategory[] = [
  'Blur',
  'Colour',
  'Light & Glow',
  'Distort',
  'Glitch & Retro',
  'Stylise',
  'Time & Motion',
  'Matte & Keying',
  'Transitions',
  'Generators',
];

export const BASE_EFFECTS: BaseEffectDef[] = [
  // Blur (9)
  { id: 'gaussian_blur', name: 'Gaussian Blur', category: 'Blur', shaderOp: 'blur_gaussian', params: [{ key: 'radius', label: 'Radius', min: 0, max: 60, step: 0.5, defaultValue: 12, unit: 'px' }, { key: 'quality', label: 'Quality', min: 1, max: 4, step: 1, defaultValue: 2 }] },
  { id: 'box_blur', name: 'Box Blur', category: 'Blur', shaderOp: 'blur_box', params: [{ key: 'radius', label: 'Radius', min: 0, max: 40, step: 0.5, defaultValue: 8, unit: 'px' }, { key: 'iterations', label: 'Passes', min: 1, max: 4, step: 1, defaultValue: 2 }] },
  { id: 'lens_blur', name: 'Lens Blur', category: 'Blur', shaderOp: 'blur_lens', params: [{ key: 'radius', label: 'Iris Radius', min: 0, max: 50, step: 0.5, defaultValue: 14 }, { key: 'highlight', label: 'Specular Boost', min: 0, max: 2, step: 0.05, defaultValue: 0.5 }] },
  { id: 'motion_blur_fx', name: 'Directional Motion Blur', category: 'Blur', shaderOp: 'blur_directional', params: [{ key: 'amount', label: 'Strength', min: 0, max: 60, step: 0.5, defaultValue: 18 }, { key: 'angle', label: 'Angle', min: -180, max: 180, step: 1, defaultValue: 0, unit: '°' }] },
  { id: 'radial_blur', name: 'Radial Spin Blur', category: 'Blur', shaderOp: 'blur_radial', params: [{ key: 'amount', label: 'Spin', min: 0, max: 45, step: 0.5, defaultValue: 12 }, { key: 'centerX', label: 'Center X', min: 0, max: 1, step: 0.01, defaultValue: 0.5 }, { key: 'centerY', label: 'Center Y', min: 0, max: 1, step: 0.01, defaultValue: 0.5 }] },
  { id: 'zoom_blur', name: 'Zoom Blur', category: 'Blur', shaderOp: 'blur_zoom', params: [{ key: 'strength', label: 'Zoom Strength', min: 0, max: 1, step: 0.01, defaultValue: 0.25 }, { key: 'centerX', label: 'Center X', min: 0, max: 1, step: 0.01, defaultValue: 0.5 }, { key: 'centerY', label: 'Center Y', min: 0, max: 1, step: 0.01, defaultValue: 0.5 }] },
  { id: 'directional_blur', name: 'Directional Streak', category: 'Blur', shaderOp: 'blur_directional', params: [{ key: 'amount', label: 'Length', min: 0, max: 80, step: 1, defaultValue: 22 }, { key: 'angle', label: 'Angle', min: -180, max: 180, step: 1, defaultValue: 45, unit: '°' }] },
  { id: 'tilt_shift', name: 'Tilt-Shift Blur', category: 'Blur', shaderOp: 'blur_tilt_shift', params: [{ key: 'blur', label: 'Blur', min: 0, max: 35, step: 0.5, defaultValue: 14 }, { key: 'focusY', label: 'Focus Y', min: 0, max: 1, step: 0.01, defaultValue: 0.5 }, { key: 'band', label: 'Focus Band', min: 0.05, max: 0.6, step: 0.01, defaultValue: 0.2 }] },
  { id: 'blur_alpha', name: 'Blur Alpha Edge', category: 'Blur', shaderOp: 'blur_alpha', params: [{ key: 'radius', label: 'Edge Softness', min: 0, max: 30, step: 0.5, defaultValue: 8 }] },
  { id: 's_blur_mo_curves', name: 'S_BlurMoCurves', category: 'Blur', shaderOp: 'ae_s_blurmocurves', params: [{ key: 'zDist', label: 'Z Dist', min: 0.5, max: 2.0, step: 0.02, defaultValue: 1.15 }, { key: 'rotate', label: 'Rotate', min: -45, max: 45, step: 0.5, defaultValue: 6, unit: '°' }, { key: 'shiftX', label: 'Shift X', min: -0.5, max: 0.5, step: 0.01, defaultValue: 0.08 }, { key: 'blur', label: 'Curve Blur', min: 0, max: 1, step: 0.02, defaultValue: 0.45 }] },
  { id: 'cc_radial_fast_blur', name: 'CC Radial Fast Blur', category: 'Blur', shaderOp: 'blur_zoom', params: [{ key: 'strength', label: 'Amount', min: 0, max: 1, step: 0.01, defaultValue: 0.42 }, { key: 'centerX', label: 'Center X', min: 0, max: 1, step: 0.01, defaultValue: 0.5 }, { key: 'centerY', label: 'Center Y', min: 0, max: 1, step: 0.01, defaultValue: 0.5 }] },

  // Colour (17)
  { id: 'brightness_contrast', name: 'Brightness / Contrast', category: 'Colour', shaderOp: 'color_bc', params: [{ key: 'brightness', label: 'Brightness', min: -1, max: 1, step: 0.02, defaultValue: 0 }, { key: 'contrast', label: 'Contrast', min: -1, max: 1, step: 0.02, defaultValue: 0.15 }] },
  { id: 'hsl_adjust', name: 'Hue / Saturation / Lightness', category: 'Colour', shaderOp: 'color_hsl', params: [{ key: 'hue', label: 'Hue', min: -180, max: 180, step: 1, defaultValue: 0, unit: '°' }, { key: 'saturation', label: 'Saturation', min: -1, max: 1, step: 0.02, defaultValue: 0.15 }, { key: 'lightness', label: 'Lightness', min: -1, max: 1, step: 0.02, defaultValue: 0 }] },
  { id: 'levels', name: 'Levels', category: 'Colour', shaderOp: 'color_levels', params: [{ key: 'blackPoint', label: 'Blacks', min: 0, max: 0.5, step: 0.01, defaultValue: 0.04 }, { key: 'gamma', label: 'Gamma', min: 0.2, max: 3, step: 0.02, defaultValue: 1 }, { key: 'whitePoint', label: 'Whites', min: 0.5, max: 1, step: 0.01, defaultValue: 0.96 }] },
  { id: 'curves', name: 'Tone Curves', category: 'Colour', shaderOp: 'color_curves', params: [{ key: 'shadows', label: 'Shadows', min: -0.5, max: 0.5, step: 0.01, defaultValue: -0.08 }, { key: 'midtones', label: 'Midtones', min: -0.5, max: 0.5, step: 0.01, defaultValue: 0.05 }, { key: 'highlights', label: 'Highlights', min: -0.5, max: 0.5, step: 0.01, defaultValue: 0.08 }] },
  { id: 'exposure', name: 'Exposure & Offset', category: 'Colour', shaderOp: 'color_exposure', params: [{ key: 'exposure', label: 'EV', min: -3, max: 3, step: 0.05, defaultValue: 0.3 }, { key: 'offset', label: 'Offset', min: -0.3, max: 0.3, step: 0.01, defaultValue: 0 }] },
  { id: 'gradient_map', name: 'Gradient Map', category: 'Colour', shaderOp: 'color_gradient_map', params: [{ key: 'hueA', label: 'Shadow Hue', min: 0, max: 360, step: 1, defaultValue: 250 }, { key: 'hueB', label: 'Highlight Hue', min: 0, max: 360, step: 1, defaultValue: 190 }, { key: 'strength', label: 'Blend', min: 0, max: 1, step: 0.02, defaultValue: 0.85 }] },
  { id: 'colorize', name: 'Colorize Tint', category: 'Colour', shaderOp: 'color_colorize', params: [{ key: 'hue', label: 'Hue', min: 0, max: 360, step: 1, defaultValue: 255 }, { key: 'saturation', label: 'Sat', min: 0, max: 1, step: 0.02, defaultValue: 0.7 }] },
  { id: 'color_mix', name: 'Channel Color Mix', category: 'Colour', shaderOp: 'color_mix', params: [{ key: 'red', label: 'Red Gain', min: 0, max: 2, step: 0.02, defaultValue: 1.05 }, { key: 'green', label: 'Green Gain', min: 0, max: 2, step: 0.02, defaultValue: 0.98 }, { key: 'blue', label: 'Blue Gain', min: 0, max: 2, step: 0.02, defaultValue: 1.12 }] },
  { id: 'color_balance', name: 'Color Balance', category: 'Colour', shaderOp: 'color_balance', params: [{ key: 'warmth', label: 'Warm / Cool', min: -1, max: 1, step: 0.02, defaultValue: -0.15 }, { key: 'magenta', label: 'Green / Magenta', min: -1, max: 1, step: 0.02, defaultValue: 0.05 }] },
  { id: 'duotone', name: 'Duotone / Tritone', category: 'Colour', shaderOp: 'color_duotone', params: [{ key: 'hueA', label: 'Dark Hue', min: 0, max: 360, step: 1, defaultValue: 260 }, { key: 'hueB', label: 'Light Hue', min: 0, max: 360, step: 1, defaultValue: 185 }] },
  { id: 'bleach_bypass', name: 'Bleach Bypass', category: 'Colour', shaderOp: 'color_bleach', params: [{ key: 'amount', label: 'Amount', min: 0, max: 1, step: 0.02, defaultValue: 0.65 }, { key: 'contrast', label: 'Silver Contrast', min: 0, max: 1, step: 0.02, defaultValue: 0.35 }] },
  { id: 'invert', name: 'Invert Channels', category: 'Colour', shaderOp: 'color_invert', params: [{ key: 'amount', label: 'Amount', min: 0, max: 1, step: 0.02, defaultValue: 1 }] },
  { id: 'threshold', name: 'Threshold B&W', category: 'Colour', shaderOp: 'color_threshold', params: [{ key: 'cutoff', label: 'Threshold', min: 0, max: 1, step: 0.01, defaultValue: 0.5 }, { key: 'softness', label: 'Softness', min: 0, max: 0.25, step: 0.01, defaultValue: 0.04 }] },
  { id: 'posterize', name: 'Posterize Levels', category: 'Colour', shaderOp: 'color_posterize', params: [{ key: 'levels', label: 'Bands', min: 2, max: 16, step: 1, defaultValue: 6 }] },
  { id: 'temperature_tint', name: 'Temperature / Tint', category: 'Colour', shaderOp: 'color_temp', params: [{ key: 'temp', label: 'Temperature', min: -1, max: 1, step: 0.02, defaultValue: 0.2 }, { key: 'tint', label: 'Tint', min: -1, max: 1, step: 0.02, defaultValue: -0.05 }] },
  { id: 'lut_grade', name: 'Cinematic LUT Grade', category: 'Colour', shaderOp: 'color_lut', params: [{ key: 'tealOrange', label: 'Teal/Orange', min: 0, max: 1, step: 0.02, defaultValue: 0.6 }, { key: 'fade', label: 'Film Lift', min: 0, max: 0.25, step: 0.01, defaultValue: 0.06 }] },
  { id: 'oklab_adjust', name: 'Oklab Perceptual Grade', category: 'Colour', shaderOp: 'color_oklab', params: [{ key: 'chroma', label: 'Chroma', min: 0, max: 2, step: 0.02, defaultValue: 1.2 }, { key: 'luma', label: 'Luma Boost', min: -0.5, max: 0.5, step: 0.01, defaultValue: 0.05 }] },
  { id: 'cc_toner', name: 'CC Toner (Tritone)', category: 'Colour', shaderOp: 'ae_cc_toner', params: [{ key: 'hueA', label: 'Shadows Hue', min: 0, max: 360, step: 1, defaultValue: 248 }, { key: 'hueB', label: 'Highlights Hue', min: 0, max: 360, step: 1, defaultValue: 188 }, { key: 'amount', label: 'Blend Amount', min: 0, max: 1, step: 0.02, defaultValue: 0.78 }] },

  // Light & Glow (10)
  { id: 'glow', name: 'Soft Glow', category: 'Light & Glow', shaderOp: 'light_glow', params: [{ key: 'intensity', label: 'Intensity', min: 0, max: 2.5, step: 0.05, defaultValue: 0.85 }, { key: 'threshold', label: 'Threshold', min: 0, max: 1, step: 0.02, defaultValue: 0.45 }, { key: 'radius', label: 'Spread', min: 1, max: 30, step: 0.5, defaultValue: 10 }] },
  { id: 's_glow', name: 'S_Glow (Sapphire)', category: 'Light & Glow', shaderOp: 'light_glow', params: [{ key: 'intensity', label: 'Brightness', min: 0, max: 2.5, step: 0.05, defaultValue: 1.25 }, { key: 'threshold', label: 'Threshold', min: 0, max: 1, step: 0.02, defaultValue: 0.35 }, { key: 'radius', label: 'Glow Width', min: 1, max: 32, step: 0.5, defaultValue: 14 }] },
  { id: 'cc_light_sweep', name: 'CC Light Sweep', category: 'Light & Glow', shaderOp: 'ae_cc_light_sweep', params: [{ key: 'center', label: 'Sweep Pos', min: -0.4, max: 1.4, step: 0.01, defaultValue: 0.5 }, { key: 'width', label: 'Width', min: 0.03, max: 0.6, step: 0.01, defaultValue: 0.18 }, { key: 'angle', label: 'Direction', min: -90, max: 90, step: 1, defaultValue: 32, unit: '°' }, { key: 'intensity', label: 'Light Intensity', min: 0, max: 2.5, step: 0.05, defaultValue: 1.25 }] },
  { id: 'chromatic_glow', name: 'Chromatic Glow', category: 'Light & Glow', shaderOp: 'light_chromatic_glow', params: [{ key: 'intensity', label: 'Intensity', min: 0, max: 2.5, step: 0.05, defaultValue: 1.0 }, { key: 'shift', label: 'Prism Shift', min: 0, max: 20, step: 0.5, defaultValue: 6 }] },
  { id: 'light_leaks', name: 'Film Light Leaks', category: 'Light & Glow', shaderOp: 'light_leaks', params: [{ key: 'intensity', label: 'Intensity', min: 0, max: 1.5, step: 0.02, defaultValue: 0.65 }, { key: 'hue', label: 'Leak Hue', min: 0, max: 360, step: 1, defaultValue: 28 }, { key: 'position', label: 'Sweep', min: 0, max: 1, step: 0.01, defaultValue: 0.3 }] },
  { id: 'light_rays', name: 'Volumetric Light Rays', category: 'Light & Glow', shaderOp: 'light_rays', params: [{ key: 'intensity', label: 'Rays', min: 0, max: 2, step: 0.05, defaultValue: 0.7 }, { key: 'centerX', label: 'Origin X', min: 0, max: 1, step: 0.01, defaultValue: 0.5 }, { key: 'centerY', label: 'Origin Y', min: 0, max: 1, step: 0.01, defaultValue: 0.2 }] },
  { id: 'lens_flare_fx', name: 'Anamorphic Lens Flare', category: 'Light & Glow', shaderOp: 'light_flare', params: [{ key: 'intensity', label: 'Brightness', min: 0, max: 2, step: 0.05, defaultValue: 0.85 }, { key: 'posX', label: 'Source X', min: 0, max: 1, step: 0.01, defaultValue: 0.7 }, { key: 'posY', label: 'Source Y', min: 0, max: 1, step: 0.01, defaultValue: 0.3 }] },
  { id: 'vignette', name: 'Cinematic Vignette', category: 'Light & Glow', shaderOp: 'light_vignette', params: [{ key: 'amount', label: 'Darkness', min: 0, max: 1, step: 0.02, defaultValue: 0.55 }, { key: 'roundness', label: 'Radius', min: 0.2, max: 1.2, step: 0.02, defaultValue: 0.65 }] },
  { id: 'bloom', name: 'Optical Bloom', category: 'Light & Glow', shaderOp: 'light_bloom', params: [{ key: 'intensity', label: 'Bloom', min: 0, max: 2, step: 0.05, defaultValue: 0.75 }, { key: 'threshold', label: 'Knee', min: 0.1, max: 0.95, step: 0.02, defaultValue: 0.6 }] },
  { id: 'film_grain', name: '35mm Film Grain', category: 'Light & Glow', shaderOp: 'light_grain', params: [{ key: 'amount', label: 'Grain', min: 0, max: 0.4, step: 0.01, defaultValue: 0.09 }, { key: 'size', label: 'Grain Size', min: 1, max: 4, step: 0.2, defaultValue: 1.5 }] },

  // Distort (15)
  { id: 'wave_warp', name: 'Wave Warp', category: 'Distort', shaderOp: 'distort_wave', params: [{ key: 'amplitude', label: 'Amplitude', min: 0, max: 0.12, step: 0.002, defaultValue: 0.025 }, { key: 'frequency', label: 'Frequency', min: 1, max: 30, step: 0.5, defaultValue: 8 }, { key: 'phase', label: 'Phase', min: 0, max: 20, step: 0.1, defaultValue: 0 }] },
  { id: 'ripple', name: 'Water Ripple', category: 'Distort', shaderOp: 'distort_ripple', params: [{ key: 'amplitude', label: 'Strength', min: 0, max: 0.1, step: 0.002, defaultValue: 0.02 }, { key: 'frequency', label: 'Rings', min: 4, max: 40, step: 1, defaultValue: 18 }, { key: 'phase', label: 'Phase', min: 0, max: 20, step: 0.1, defaultValue: 0 }] },
  { id: 'twirl', name: 'Twirl / Twist', category: 'Distort', shaderOp: 'distort_twirl', params: [{ key: 'angle', label: 'Twist Angle', min: -8, max: 8, step: 0.1, defaultValue: 2.2 }, { key: 'radius', label: 'Radius', min: 0.1, max: 1, step: 0.02, defaultValue: 0.5 }] },
  { id: 'bulge', name: 'Bulge', category: 'Distort', shaderOp: 'distort_bulge', params: [{ key: 'strength', label: 'Bulge', min: -1, max: 1, step: 0.02, defaultValue: 0.45 }, { key: 'radius', label: 'Radius', min: 0.1, max: 1, step: 0.02, defaultValue: 0.5 }] },
  { id: 'pinch', name: 'Pinch', category: 'Distort', shaderOp: 'distort_bulge', params: [{ key: 'strength', label: 'Pinch', min: -1, max: 0, step: 0.02, defaultValue: -0.45 }, { key: 'radius', label: 'Radius', min: 0.1, max: 1, step: 0.02, defaultValue: 0.5 }] },
  { id: 'mesh_warp', name: 'Mesh Warp Grid', category: 'Distort', shaderOp: 'distort_mesh', params: [{ key: 'bendX', label: 'Bend X', min: -0.4, max: 0.4, step: 0.01, defaultValue: 0.12 }, { key: 'bendY', label: 'Bend Y', min: -0.4, max: 0.4, step: 0.01, defaultValue: -0.08 }] },
  { id: 'lens_distortion', name: 'Lens Distortion', category: 'Distort', shaderOp: 'distort_lens', params: [{ key: 'k1', label: 'Barrel / Pincushion', min: -0.8, max: 0.8, step: 0.02, defaultValue: 0.25 }] },
  { id: 'optics_comp', name: 'Optics Compensation', category: 'Distort', shaderOp: 'distort_lens', params: [{ key: 'k1', label: 'FOV Reverse', min: -0.8, max: 0.8, step: 0.02, defaultValue: -0.35 }] },
  { id: 'magnify', name: 'Magnify Loupe', category: 'Distort', shaderOp: 'distort_magnify', params: [{ key: 'zoom', label: 'Magnification', min: 1, max: 4, step: 0.05, defaultValue: 1.8 }, { key: 'radius', label: 'Lens Radius', min: 0.08, max: 0.6, step: 0.01, defaultValue: 0.28 }] },
  { id: 'page_turn', name: 'Page Turn Curl', category: 'Distort', shaderOp: 'distort_page', params: [{ key: 'progress', label: 'Curl Progress', min: 0, max: 1, step: 0.01, defaultValue: 0.35 }] },
  { id: 'fold', name: 'Origami Fold', category: 'Distort', shaderOp: 'distort_fold', params: [{ key: 'folds', label: 'Folds', min: 2, max: 12, step: 1, defaultValue: 4 }, { key: 'depth', label: 'Angle', min: 0, max: 1, step: 0.02, defaultValue: 0.35 }] },
  { id: 'mirror', name: 'Mirror Symmetry', category: 'Distort', shaderOp: 'distort_mirror', params: [{ key: 'mode', label: 'Axis (0=H,1=V,2=Quad)', min: 0, max: 2, step: 1, defaultValue: 0 }] },
  { id: 'kaleidoscope', name: 'Kaleidoscope', category: 'Distort', shaderOp: 'distort_kaleidoscope', params: [{ key: 'segments', label: 'Segments', min: 3, max: 16, step: 1, defaultValue: 6 }, { key: 'angle', label: 'Rotation', min: 0, max: 360, step: 1, defaultValue: 0, unit: '°' }] },
  { id: 'displacement_map', name: 'Displacement Map', category: 'Distort', shaderOp: 'distort_displace', params: [{ key: 'scaleX', label: 'Horizontal', min: 0, max: 0.15, step: 0.005, defaultValue: 0.04 }, { key: 'scaleY', label: 'Vertical', min: 0, max: 0.15, step: 0.005, defaultValue: 0.04 }] },
  { id: 'turbulence', name: 'Turbulent Displace', category: 'Distort', shaderOp: 'distort_turbulence', params: [{ key: 'amount', label: 'Amount', min: 0, max: 0.12, step: 0.002, defaultValue: 0.03 }, { key: 'scale', label: 'Scale', min: 1, max: 20, step: 0.5, defaultValue: 5 }] },

  // Glitch & Retro (9)
  { id: 'rgb_split', name: 'RGB Split / Chromatic Aberration', category: 'Glitch & Retro', shaderOp: 'glitch_rgb', params: [{ key: 'amount', label: 'Offset', min: 0, max: 30, step: 0.5, defaultValue: 7, unit: 'px' }, { key: 'angle', label: 'Angle', min: 0, max: 360, step: 1, defaultValue: 0, unit: '°' }] },
  { id: 'glitch_scan', name: 'Glitch Scanlines', category: 'Glitch & Retro', shaderOp: 'glitch_scan', params: [{ key: 'jitter', label: 'Tear Amount', min: 0, max: 0.15, step: 0.005, defaultValue: 0.04 }, { key: 'speed', label: 'Flicker', min: 0, max: 10, step: 0.2, defaultValue: 3 }] },
  { id: 'glitch_diffusion', name: 'Glitch Diffusion', category: 'Glitch & Retro', shaderOp: 'glitch_diffusion', params: [{ key: 'amount', label: 'Spread', min: 0, max: 1, step: 0.02, defaultValue: 0.45 }] },
  { id: 'digital_noise', name: 'Digital Signal Noise', category: 'Glitch & Retro', shaderOp: 'glitch_noise', params: [{ key: 'amount', label: 'Static', min: 0, max: 1, step: 0.02, defaultValue: 0.28 }] },
  { id: 'vhs_tape', name: 'VHS Analog Tape', category: 'Glitch & Retro', shaderOp: 'glitch_vhs', params: [{ key: 'warp', label: 'Tracking', min: 0, max: 1, step: 0.02, defaultValue: 0.55 }, { key: 'bleed', label: 'Chroma Bleed', min: 0, max: 1, step: 0.02, defaultValue: 0.65 }] },
  { id: 'crt_scan', name: 'CRT Phosphor Tube', category: 'Glitch & Retro', shaderOp: 'glitch_crt', params: [{ key: 'scanlines', label: 'Scanlines', min: 0, max: 1, step: 0.02, defaultValue: 0.6 }, { key: 'curvature', label: 'Tube Curve', min: 0, max: 0.5, step: 0.02, defaultValue: 0.18 }] },
  { id: 'pixel_sort', name: 'Pixel Sort Streak', category: 'Glitch & Retro', shaderOp: 'glitch_pixelsort', params: [{ key: 'threshold', label: 'Luma Cutoff', min: 0, max: 1, step: 0.02, defaultValue: 0.45 }, { key: 'stretch', label: 'Streak', min: 0, max: 1, step: 0.02, defaultValue: 0.5 }] },
  { id: 'datamosh', name: 'Datamosh Blocks', category: 'Glitch & Retro', shaderOp: 'glitch_datamosh', params: [{ key: 'blockSize', label: 'Macroblocks', min: 4, max: 48, step: 2, defaultValue: 16 }, { key: 'corrupt', label: 'Corruption', min: 0, max: 1, step: 0.02, defaultValue: 0.45 }] },
  { id: 'color_flicker', name: 'Color Flicker Strobe', category: 'Glitch & Retro', shaderOp: 'glitch_flicker', params: [{ key: 'intensity', label: 'Strobe', min: 0, max: 1, step: 0.02, defaultValue: 0.4 }, { key: 'rate', label: 'Speed', min: 1, max: 30, step: 1, defaultValue: 12 }] },

  // Stylise (10)
  { id: 'mosaic_pixelate', name: 'Mosaic / Pixelate', category: 'Stylise', shaderOp: 'style_pixelate', params: [{ key: 'size', label: 'Cell Size', min: 2, max: 64, step: 1, defaultValue: 12, unit: 'px' }] },
  { id: 'neon_edges', name: 'Neon Edges', category: 'Stylise', shaderOp: 'style_neon_edges', params: [{ key: 'gain', label: 'Edge Glow', min: 0.5, max: 5, step: 0.1, defaultValue: 2.2 }, { key: 'hue', label: 'Edge Hue', min: 0, max: 360, step: 1, defaultValue: 265 }] },
  { id: 'color_emboss', name: 'Color Emboss', category: 'Stylise', shaderOp: 'style_emboss', params: [{ key: 'depth', label: 'Relief', min: 0, max: 4, step: 0.1, defaultValue: 1.5 }] },
  { id: 'edge_detect', name: 'Sobel Edge Detect', category: 'Stylise', shaderOp: 'style_edge', params: [{ key: 'strength', label: 'Contrast', min: 0.5, max: 5, step: 0.1, defaultValue: 1.8 }] },
  { id: 'halftone', name: 'Halftone Dots', category: 'Stylise', shaderOp: 'style_halftone', params: [{ key: 'scale', label: 'Dot Pitch', min: 4, max: 32, step: 1, defaultValue: 10 }] },
  { id: 'sketch', name: 'Pencil Sketch', category: 'Stylise', shaderOp: 'style_sketch', params: [{ key: 'stroke', label: 'Ink Weight', min: 0.2, max: 2, step: 0.05, defaultValue: 1.0 }] },
  { id: 'cartoon', name: 'Cel Cartoon', category: 'Stylise', shaderOp: 'style_cartoon', params: [{ key: 'bands', label: 'Shade Steps', min: 2, max: 8, step: 1, defaultValue: 4 }, { key: 'ink', label: 'Outline', min: 0, max: 2, step: 0.05, defaultValue: 1.0 }] },
  { id: 'oil_paint', name: 'Oil Paint Brush', category: 'Stylise', shaderOp: 'style_oil', params: [{ key: 'radius', label: 'Brush Size', min: 1, max: 8, step: 1, defaultValue: 3 }] },
  { id: 'color_contours', name: 'Color Contours', category: 'Stylise', shaderOp: 'style_contours', params: [{ key: 'steps', label: 'Iso Lines', min: 3, max: 20, step: 1, defaultValue: 8 }] },
  { id: 'paper_texture', name: 'Paper Fiber Texture', category: 'Stylise', shaderOp: 'style_paper', params: [{ key: 'amount', label: 'Texture', min: 0, max: 1, step: 0.02, defaultValue: 0.35 }] },
  { id: 's_sharpen', name: 'S_Sharpen', category: 'Stylise', shaderOp: 'ae_s_sharpen', params: [{ key: 'amount', label: 'Amount', min: 0, max: 5, step: 0.05, defaultValue: 1.75 }, { key: 'radius', label: 'Width / Radius', min: 0.5, max: 8, step: 0.1, defaultValue: 1.8, unit: 'px' }, { key: 'threshold', label: 'Threshold', min: 0, max: 0.3, step: 0.005, defaultValue: 0.015 }] },
  { id: 'ae_unsharp_mask', name: 'AE Unsharp Mask', category: 'Stylise', shaderOp: 'ae_s_sharpen', params: [{ key: 'amount', label: 'Amount', min: 0, max: 5, step: 0.05, defaultValue: 1.4 }, { key: 'radius', label: 'Radius', min: 0.5, max: 10, step: 0.1, defaultValue: 2.4, unit: 'px' }, { key: 'threshold', label: 'Threshold', min: 0, max: 0.3, step: 0.005, defaultValue: 0.03 }] },

  // Time & Motion (8)
  { id: 'echo', name: 'Echo Trails', category: 'Time & Motion', shaderOp: 'time_echo', params: [{ key: 'echoes', label: 'Echoes', min: 1, max: 12, step: 1, defaultValue: 5 }, { key: 'decay', label: 'Decay', min: 0.1, max: 0.95, step: 0.05, defaultValue: 0.7 }] },
  { id: 'motion_tile', name: 'Motion Tile', category: 'Time & Motion', shaderOp: 'time_tile', params: [{ key: 'repeatX', label: 'Tiles X', min: 1, max: 6, step: 0.25, defaultValue: 2 }, { key: 'repeatY', label: 'Tiles Y', min: 1, max: 6, step: 0.25, defaultValue: 2 }, { key: 'mirror', label: 'Mirror Edges', min: 0, max: 1, step: 1, defaultValue: 1 }] },
  { id: 's_shake', name: 'S_Shake (Sapphire)', category: 'Time & Motion', shaderOp: 'ae_s_shake', params: [{ key: 'amplitude', label: 'Amplitude', min: 0, max: 0.08, step: 0.002, defaultValue: 0.022 }, { key: 'frequency', label: 'Frequency', min: 1, max: 30, step: 0.5, defaultValue: 10 }, { key: 'rotation', label: 'Tilt Shake', min: 0, max: 15, step: 0.5, defaultValue: 2.5, unit: '°' }] },
  { id: 'motion_stretch', name: 'Motion Stretch', category: 'Time & Motion', shaderOp: 'time_stretch', params: [{ key: 'stretch', label: 'Stretch', min: 0.2, max: 3, step: 0.05, defaultValue: 1.4 }] },
  { id: 'freeze_frame', name: 'Freeze Frame', category: 'Time & Motion', shaderOp: 'time_freeze', params: [{ key: 'holdTime', label: 'Hold At (s)', min: 0, max: 30, step: 0.1, defaultValue: 1.0 }] },
  { id: 'reverse_time', name: 'Reverse Playback', category: 'Time & Motion', shaderOp: 'time_reverse', params: [{ key: 'active', label: 'Enabled', min: 0, max: 1, step: 1, defaultValue: 1 }] },
  { id: 'speed_ramp', name: 'Speed Ramp (Optical Blend)', category: 'Time & Motion', shaderOp: 'time_speed_ramp', params: [{ key: 'speed', label: 'Speed ×', min: 0.1, max: 4, step: 0.05, defaultValue: 0.5 }, { key: 'flowBlend', label: 'Optical Flow Blend', min: 0, max: 1, step: 0.05, defaultValue: 0.8 }] },
  { id: 'time_remap', name: 'Time Remap', category: 'Time & Motion', shaderOp: 'time_remap', params: [{ key: 'targetTime', label: 'Source Time (s)', min: 0, max: 30, step: 0.05, defaultValue: 0 }] },

  // Matte & Keying (6)
  { id: 'chroma_key', name: 'Chroma Key', category: 'Matte & Keying', shaderOp: 'matte_chroma', params: [{ key: 'hue', label: 'Key Hue', min: 0, max: 360, step: 1, defaultValue: 120 }, { key: 'tolerance', label: 'Tolerance', min: 0.02, max: 0.6, step: 0.01, defaultValue: 0.22 }, { key: 'softness', label: 'Edge Feather', min: 0, max: 0.3, step: 0.01, defaultValue: 0.08 }] },
  { id: 'luma_key', name: 'Luma Key', category: 'Matte & Keying', shaderOp: 'matte_luma', params: [{ key: 'threshold', label: 'Cutoff', min: 0, max: 1, step: 0.01, defaultValue: 0.18 }, { key: 'softness', label: 'Softness', min: 0, max: 0.3, step: 0.01, defaultValue: 0.06 }] },
  { id: 'matte_choker', name: 'Matte Choker', category: 'Matte & Keying', shaderOp: 'matte_choker', params: [{ key: 'choke', label: 'Choke / Expand', min: -1, max: 1, step: 0.02, defaultValue: 0.25 }] },
  { id: 'matte_blur', name: 'Matte Edge Blur', category: 'Matte & Keying', shaderOp: 'blur_alpha', params: [{ key: 'radius', label: 'Feather', min: 0, max: 25, step: 0.5, defaultValue: 6 }] },
  { id: 'alpha_invert', name: 'Alpha Invert', category: 'Matte & Keying', shaderOp: 'matte_invert', params: [{ key: 'active', label: 'Invert', min: 0, max: 1, step: 1, defaultValue: 1 }] },
  { id: 'track_matte_fx', name: 'Track Matte Helper', category: 'Matte & Keying', shaderOp: 'matte_luma', params: [{ key: 'threshold', label: 'Density', min: 0, max: 1, step: 0.01, defaultValue: 0.5 }] },

  // Transitions (10)
  { id: 'trans_linear_wipe', name: 'Linear Wipe', category: 'Transitions', shaderOp: 'trans_linear', params: [{ key: 'progress', label: 'Progress', min: 0, max: 1, step: 0.01, defaultValue: 0.5 }, { key: 'angle', label: 'Angle', min: 0, max: 360, step: 1, defaultValue: 0, unit: '°' }, { key: 'feather', label: 'Feather', min: 0, max: 0.3, step: 0.01, defaultValue: 0.08 }] },
  { id: 'trans_gradient_wipe', name: 'Gradient Luma Wipe', category: 'Transitions', shaderOp: 'trans_gradient', params: [{ key: 'progress', label: 'Progress', min: 0, max: 1, step: 0.01, defaultValue: 0.5 }, { key: 'softness', label: 'Softness', min: 0.01, max: 0.5, step: 0.01, defaultValue: 0.12 }] },
  { id: 'trans_radial_wipe', name: 'Radial Clock Wipe', category: 'Transitions', shaderOp: 'trans_radial', params: [{ key: 'progress', label: 'Progress', min: 0, max: 1, step: 0.01, defaultValue: 0.5 }] },
  { id: 'trans_slide', name: 'Slide Push', category: 'Transitions', shaderOp: 'trans_slide', params: [{ key: 'progress', label: 'Progress', min: 0, max: 1, step: 0.01, defaultValue: 0.5 }, { key: 'dirX', label: 'Direction X', min: -1, max: 1, step: 0.1, defaultValue: 1 }] },
  { id: 'trans_zoom', name: 'Hyper Zoom', category: 'Transitions', shaderOp: 'trans_zoom', params: [{ key: 'progress', label: 'Progress', min: 0, max: 1, step: 0.01, defaultValue: 0.35 }] },
  { id: 'trans_spin', name: 'Whip Spin', category: 'Transitions', shaderOp: 'trans_spin', params: [{ key: 'progress', label: 'Progress', min: 0, max: 1, step: 0.01, defaultValue: 0.35 }] },
  { id: 'trans_glitch', name: 'Glitch Cut', category: 'Transitions', shaderOp: 'trans_glitch', params: [{ key: 'progress', label: 'Progress', min: 0, max: 1, step: 0.01, defaultValue: 0.45 }] },
  { id: 'trans_flash', name: 'Exposure Flash', category: 'Transitions', shaderOp: 'trans_flash', params: [{ key: 'progress', label: 'Flash Peak', min: 0, max: 1, step: 0.01, defaultValue: 0.5 }] },
  { id: 'trans_whip', name: 'Whip Pan Blur', category: 'Transitions', shaderOp: 'trans_whip', params: [{ key: 'progress', label: 'Intensity', min: 0, max: 1, step: 0.01, defaultValue: 0.5 }] },
  { id: 'trans_cube', name: '3D Cube Turn', category: 'Transitions', shaderOp: 'trans_cube', params: [{ key: 'progress', label: 'Angle', min: 0, max: 1, step: 0.01, defaultValue: 0.35 }] },

  // Generators (7)
  { id: 'gen_noise', name: 'Procedural Noise', category: 'Generators', shaderOp: 'gen_noise', params: [{ key: 'scale', label: 'Scale', min: 1, max: 50, step: 1, defaultValue: 16 }, { key: 'mix', label: 'Amount', min: 0, max: 1, step: 0.02, defaultValue: 0.5 }] },
  { id: 'gen_fractal', name: 'Fractal Turbulence', category: 'Generators', shaderOp: 'gen_fractal', params: [{ key: 'scale', label: 'Scale', min: 1, max: 20, step: 0.5, defaultValue: 4 }, { key: 'speed', label: 'Evolution', min: 0, max: 5, step: 0.1, defaultValue: 1 }] },
  { id: 'gen_gradient_ramp', name: '4-Stop Gradient Ramp', category: 'Generators', shaderOp: 'gen_ramp', params: [{ key: 'hueA', label: 'Top Hue', min: 0, max: 360, step: 1, defaultValue: 255 }, { key: 'hueB', label: 'Bottom Hue', min: 0, max: 360, step: 1, defaultValue: 190 }] },
  { id: 'gen_grid', name: 'Technical Grid', category: 'Generators', shaderOp: 'gen_grid', params: [{ key: 'cells', label: 'Subdivisions', min: 2, max: 40, step: 1, defaultValue: 10 }, { key: 'thickness', label: 'Line Width', min: 0.01, max: 0.15, step: 0.005, defaultValue: 0.04 }] },
  { id: 'gen_stripes', name: 'Kinetic Stripes', category: 'Generators', shaderOp: 'gen_stripes', params: [{ key: 'count', label: 'Stripes', min: 2, max: 40, step: 1, defaultValue: 12 }, { key: 'angle', label: 'Angle', min: 0, max: 180, step: 1, defaultValue: 45, unit: '°' }] },
  { id: 'gen_particles', name: 'Starfield Particles', category: 'Generators', shaderOp: 'gen_particles', params: [{ key: 'density', label: 'Density', min: 10, max: 120, step: 2, defaultValue: 48 }, { key: 'glow', label: 'Glow', min: 0.2, max: 2, step: 0.05, defaultValue: 1 }] },
  { id: 'gen_audio_spectrum', name: 'Audio Spectrum Bars', category: 'Generators', shaderOp: 'gen_spectrum', params: [{ key: 'bars', label: 'Bands', min: 8, max: 64, step: 2, defaultValue: 32 }, { key: 'sensitivity', label: 'Gain', min: 0.2, max: 3, step: 0.05, defaultValue: 1.4 }] },
];

const ADJECTIVES = [
  'Soft',
  'Crisp',
  'Dreamy',
  'Kinetic',
  'Cinematic',
  'Deep',
  'Velvet',
  'Arctic',
  'Solar',
  'Nocturne',
  'Hyper',
  'Subtle',
];

const VARIANTS = ['01', '02', 'Pro', 'Air', 'Max', 'Ultra', 'Studio', 'Raw', 'Pulse', 'Shift'];

/**
 * Generates 650+ searchable named presets deterministically from the 71 base GLSL effects.
 */
export function buildEffectPresets(): EffectPreset[] {
  const presets: EffectPreset[] = [];
  let index = 0;

  // Hand-curated signature presets first
  const signatures: Array<{
    name: string;
    baseEffectId: string;
    params: Record<string, number>;
    tags: string[];
  }> = [
    { name: 'Neon Glow Soft', baseEffectId: 'glow', params: { intensity: 1.15, threshold: 0.35, radius: 14 }, tags: ['glow', 'neon', 'soft'] },
    { name: 'VHS Tape 02', baseEffectId: 'vhs_tape', params: { warp: 0.65, bleed: 0.78 }, tags: ['retro', 'vhs', 'tape'] },
    { name: 'Cinematic Teal & Orange', baseEffectId: 'lut_grade', params: { tealOrange: 0.85, fade: 0.08 }, tags: ['cinema', 'teal', 'grade'] },
    { name: 'Prism Split Subtle', baseEffectId: 'rgb_split', params: { amount: 5.5, angle: 12 }, tags: ['chromatic', 'rgb'] },
    { name: 'Electric Violet Aura', baseEffectId: 'chromatic_glow', params: { intensity: 1.4, shift: 9 }, tags: ['violet', 'aura'] },
    { name: 'Dreamy Anamorphic Flare', baseEffectId: 'lens_flare_fx', params: { intensity: 1.1, posX: 0.72, posY: 0.28 }, tags: ['flare', 'cinema'] },
    { name: 'Analog 35mm Dust', baseEffectId: 'film_grain', params: { amount: 0.14, size: 1.8 }, tags: ['film', 'grain'] },
    { name: 'Liquid Glass Frost', baseEffectId: 'gaussian_blur', params: { radius: 22, quality: 3 }, tags: ['blur', 'glass'] },
    { name: 'S_Sharpen Crisp Edge', baseEffectId: 's_sharpen', params: { amount: 2.1, radius: 1.6, threshold: 0.015 }, tags: ['ae', 'sapphire', 's_sharpen', 'sharpen', 'crisp'] },
    { name: 'AE Unsharp Mask Studio', baseEffectId: 'ae_unsharp_mask', params: { amount: 1.65, radius: 2.2, threshold: 0.02 }, tags: ['ae', 'unsharp', 'sharpen'] },
    { name: 'S_BlurMoCurves Impact', baseEffectId: 's_blur_mo_curves', params: { zDist: 1.25, rotate: 8, shiftX: 0.1, blur: 0.55 }, tags: ['ae', 'sapphire', 'blurmocurves', 'amv', 'edit'] },
    { name: 'S_Shake Handheld Punch', baseEffectId: 's_shake', params: { amplitude: 0.028, frequency: 12, rotation: 3.5 }, tags: ['ae', 'sapphire', 'shake', 'impact'] },
    { name: 'CC Light Sweep Gold', baseEffectId: 'cc_light_sweep', params: { center: 0.5, width: 0.16, angle: 34, intensity: 1.45 }, tags: ['ae', 'cc', 'sweep', 'light'] },
    { name: 'S_Glow Sapphire Bloom', baseEffectId: 's_glow', params: { intensity: 1.35, threshold: 0.35, radius: 16 }, tags: ['ae', 'sapphire', 'glow'] },
  ];

  for (const sig of signatures) {
    const base = BASE_EFFECTS.find((e) => e.id === sig.baseEffectId)!;
    presets.push({
      id: `preset_sig_${index++}`,
      name: sig.name,
      baseEffectId: base.id,
      category: base.category,
      params: sig.params,
      tags: sig.tags,
    });
  }

  // Generate 10 deterministic parameter variations per base effect -> 71 * 10 = 710+ total presets!
  for (const base of BASE_EFFECTS) {
    for (let v = 0; v < 10; v++) {
      const adj = ADJECTIVES[(index + v) % ADJECTIVES.length];
      const tag = VARIANTS[v % VARIANTS.length];
      const ratio = (v + 1) / 10;
      const params: Record<string, number> = {};
      for (const p of base.params) {
        const span = p.max - p.min;
        const val = p.min + span * (0.15 + 0.75 * ((ratio + (p.key.length % 3) * 0.12) % 1));
        const snapped = Math.round(val / p.step) * p.step;
        params[p.key] = Number(Math.max(p.min, Math.min(p.max, snapped)).toFixed(3));
      }
      presets.push({
        id: `preset_${base.id}_${v}`,
        name: `${adj} ${base.name} ${tag}`,
        baseEffectId: base.id,
        category: base.category,
        params,
        tags: [base.category.toLowerCase(), base.name.toLowerCase(), adj.toLowerCase()],
      });
      index++;
    }
  }

  return presets;
}

export const ALL_EFFECT_PRESETS: EffectPreset[] = buildEffectPresets();

export function getBaseEffect(id: string): BaseEffectDef | undefined {
  return BASE_EFFECTS.find((e) => e.id === id);
}
