import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  HERO_PALETTES,
  classifyHeroSurface,
  computeOverhaulPulse,
  getHeroOutlineProfile,
  getHeroPbrRecipe,
  type HeroFormKind,
  type HeroSurfaceClass,
} from './heroOverhaulLogic';

describe('heroOverhaulLogic', () => {
  it('classifies kitty fur, eyes, nose, ink, collar gold, and glowing gems accurately', () => {
    assert.equal(classifyHeroSurface('kitty', 'TorsoMain', 'K_red_Body', false), 'fur_velvet');
    assert.equal(classifyHeroSurface('kitty', 'Skull', 'K_blue_Head', false), 'fur_velvet');
    assert.equal(classifyHeroSurface('kitty', 'Eye_L', 'K_red_Eye', false), 'glossy_eye');
    assert.equal(classifyHeroSurface('kitty', 'Nose', 'K_red_Nose', false), 'glossy_nose');
    assert.equal(classifyHeroSurface('kitty', 'Whiskers', 'K_red_Ink', false), 'ink_accent');
    assert.equal(classifyHeroSurface('kitty', 'Collar', 'K_red_Collar', false), 'chrome_gold');
    assert.equal(classifyHeroSurface('kitty', 'Metal_PawTag', 'K_red_Metal', false), 'chrome_gold');
    assert.equal(classifyHeroSurface('kitty', 'Glow_CollarGem', 'K_red_Gem', true), 'emissive_core');
    assert.equal(classifyHeroSurface('kitty', 'ScarfTail_-1', 'K_red_Main', false), 'velvet_cloth');
  });

  it('classifies morphed hero armor, visor glass, undersuit, cloth cape, chrome trim, and glowing cores', () => {
    assert.equal(classifyHeroSurface('hero', 'ChestArmor', 'H_red_Armor', false), 'hero_armor');
    assert.equal(classifyHeroSurface('hero', 'Glow_Visor', 'H_red_Visor', true), 'visor_glass');
    assert.equal(classifyHeroSurface('hero', 'Abs', 'H_red_Undersuit', false), 'dark_frame');
    assert.equal(classifyHeroSurface('hero', 'Boot_L', 'H_red_White', false), 'pearl_white');
    assert.equal(classifyHeroSurface('hero', 'CapeSeg1', 'H_red_Cloth', false), 'velvet_cloth');
    assert.equal(classifyHeroSurface('hero', 'Metal_PauldronFin_L', 'H_red_MetalTrim', false), 'chrome_steel');
    assert.equal(classifyHeroSurface('hero', 'Glow_ChestCore', 'H_red_Glow', true), 'emissive_core');
  });

  it('classifies individual zord and Mega Zord armor, gold manes, chrome thrusters, visors, and cores', () => {
    assert.equal(classifyHeroSurface('mech', 'FlankArmor_L', 'red_ArmorPrimary', false), 'mecha_armor');
    assert.equal(classifyHeroSurface('mech', 'LionManeFin_0', 'Metal_Gold', false), 'chrome_gold');
    assert.equal(classifyHeroSurface('mech', 'Metal_ThrusterNozzle_L', 'Metal_Steel', false), 'chrome_steel');
    assert.equal(classifyHeroSurface('mech', 'Glow_MechVisor', 'red_GlowVisor', true), 'visor_glass');
    assert.equal(classifyHeroSurface('mech', 'Glow_Cockpit', 'red_GlowVisor', true), 'visor_glass');
    assert.equal(classifyHeroSurface('mech', 'Glow_ChestCore', 'red_GlowCore', true), 'emissive_core');

    assert.equal(classifyHeroSurface('giant', 'UpperChestMain', 'Titan_Red', false), 'mecha_armor');
    assert.equal(classifyHeroSurface('giant', 'HeadHelmet', 'Titan_White', false), 'pearl_white');
    assert.equal(classifyHeroSurface('giant', 'HeadVCrest_L', 'Metal_Gold', false), 'chrome_gold');
    assert.equal(classifyHeroSurface('giant', 'Glow_GiantVisor', 'Glow_Cyan', true), 'visor_glass');
    assert.equal(classifyHeroSurface('giant', 'Glow_LionEye_L', 'Glow_Gold', true), 'visor_glass');
    assert.equal(classifyHeroSurface('giant', 'Metal_AbPiston_-1', 'Metal_Steel', false), 'chrome_steel');
    assert.equal(classifyHeroSurface('giant', 'PelvisCore', 'Titan_Dark', false), 'dark_frame');
  });

  it('produces valid physically bounded PBR recipes for all forms and surface classes', () => {
    const forms: HeroFormKind[] = ['kitty', 'hero', 'mech', 'giant'];
    const classes: HeroSurfaceClass[] = [
      'emissive_core',
      'visor_glass',
      'glossy_eye',
      'glossy_nose',
      'ink_accent',
      'fur_velvet',
      'velvet_cloth',
      'chrome_gold',
      'chrome_steel',
      'pearl_white',
      'dark_frame',
      'hero_armor',
      'mecha_armor',
    ];

    for (const form of forms) {
      const catKey = form === 'giant' ? 'giant' : 'red';
      for (const cls of classes) {
        const r = getHeroPbrRecipe(form, cls, catKey);
        assert.ok(r.metalness >= 0 && r.metalness <= 1, `${form}/${cls} metalness out of range`);
        assert.ok(r.roughness >= 0 && r.roughness <= 1, `${form}/${cls} roughness out of range`);
        assert.ok(r.clearcoat >= 0 && r.clearcoat <= 1, `${form}/${cls} clearcoat out of range`);
        assert.ok(r.sheen >= 0 && r.sheen <= 1, `${form}/${cls} sheen out of range`);
        assert.ok(r.envMapIntensity >= 0 && r.envMapIntensity <= 2.2, `${form}/${cls} envMapIntensity out of range`);
        assert.ok(r.hdrMultiplier >= 0 && r.hdrMultiplier <= 1.7, `${form}/${cls} hdrMultiplier safe`);
      }
    }

    // Specific craft assertions: velvet sheen on kitty fur, high clearcoat on hero/mech/giant armor
    const fur = getHeroPbrRecipe('kitty', 'fur_velvet', 'pink');
    assert.ok(fur.sheen >= 0.85, 'kitty fur must have rich velvet sheen');
    assert.equal(fur.clearcoat, 0);

    const titan = getHeroPbrRecipe('giant', 'mecha_armor', 'giant');
    assert.ok(titan.clearcoat >= 0.95, 'Mega Zord armor must have gleaming automotive clearcoat');
    assert.ok(titan.metalness >= 0.3, 'Mega Zord armor must read as anodized metallic alloy');
  });

  it('defines distinct curated palettes for all 5 cats and the Mega Zord', () => {
    const keys = ['red', 'blue', 'yellow', 'pink', 'green', 'giant'] as const;
    for (const k of keys) {
      const pal = HERO_PALETTES[k];
      assert.ok(pal.primaryHex > 0 && pal.energyHex > 0 && pal.sheenHex > 0);
    }
  });

  it('disables noisy wireframe panel edges on all hero forms while keeping sleek outlines', () => {
    for (const form of ['kitty', 'hero', 'mech', 'giant'] as HeroFormKind[]) {
      const profile = getHeroOutlineProfile(form);
      assert.equal(profile.addPanelEdges, false);
      assert.ok(profile.outlineThickness > 0 && profile.outlineThickness < 0.04);
    }
  });

  it('computes bounded smooth reactor, plume, and wing pulse animations', () => {
    const idle = computeOverhaulPulse(1.2, 0, 0, 0);
    const sprinting = computeOverhaulPulse(1.2, 1, 0.8, 0);
    assert.ok(sprinting.plumeLengthScale > idle.plumeLengthScale);
    assert.ok(sprinting.wingEnergyOpacity > idle.wingEnergyOpacity);
    assert.ok(idle.wingEnergyOpacity > 0.25 && sprinting.wingEnergyOpacity <= 0.9);
    assert.ok(idle.reactorSpinRad > 0 && idle.outerRingSpinRad < 0);
  });
});
