import * as T from 'three';
import { CAT_ORDER, CAT_SPECS, type CatId, type CatSpec } from './types';

export type Team = 'cats' | 'dogs';
export const order: CatId[] = ['yellow', 'blue', 'red', 'pink', 'green'];
const cats = structuredClone(CAT_SPECS);
function dog(
  id: CatId,
  name: string,
  role: string,
  breed: string,
  weaponName: string,
  colorNum: number,
  accentHex: string,
): CatSpec {
  return {
    ...cats[id],
    name: name + ' Dog',
    role,
    weaponName,
    mechName: breed + ' Zord',
    colorNum,
    colorHex: '#' + colorNum.toString(16).padStart(6, '0'),
    accentHex,
  };
}
// Network packets and saved controls use the original five role slots.
export const teams = {
  cats,
  dogs: {
    yellow: dog('yellow', 'Orange', 'The Scout', 'Shiba', 'Twin Crescent Daggers', 0xff7518, '#fff6de'),
    blue: dog('blue', 'Purple', 'The Infiltrator', 'Husky', 'Husky Lance', 0x8443c8, '#9cefff'),
    red: dog('red', 'Black', 'The Leader', 'Shepherd', 'Shepherd Blade', 0x272736, '#ffc464'),
    pink: dog('pink', 'Silver', 'Tech Support', 'Collie', 'Collie Bow', 0xbecddd, '#ffffff'),
    green: dog('green', 'Crimson', 'The Enforcer', 'Mastiff', 'Mastiff Maulers', 0x9d2634, '#cb875b'),
  },
};
export function activateTeam(team: Team) {
  for (const id of CAT_ORDER) Object.assign(CAT_SPECS[id], teams[team][id]);
}

type Paint = number | T.Material;
const materials = new Map<number, T.MeshStandardMaterial>();
const sphere = new T.SphereGeometry(1, 24, 16);
const cone = new T.ConeGeometry(1, 1, 10);
const gold = 0xffb835,
  steel = 0xc2d1df,
  black = 0x151925;
function paint(c: Paint) {
  if (typeof c !== 'number') return c;
  if (!materials.has(c))
    materials.set(
      c,
      new T.MeshStandardMaterial({ color: c, metalness: c === black ? 0.26 : 0.54, roughness: 0.32 }),
    );
  return materials.get(c)!;
}
function joint(p: T.Object3D, name: string, x: number, y: number, z: number) {
  const g = new T.Group();
  g.name = name;
  g.position.set(x, y, z);
  p.add(g);
  return g;
}
function part(
  p: T.Object3D,
  c: Paint,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  geo: T.BufferGeometry = sphere,
) {
  const m = new T.Mesh(geo, paint(c));
  m.position.set(x, y, z);
  m.scale.set(w, h, d);
  m.castShadow = true;
  m.receiveShadow = true;
  p.add(m);
  return m;
}
function spike(p: T.Object3D, c: Paint, x: number, y: number, z: number, w: number, h: number, angle = 0) {
  const m = part(p, c, x, y, z, w, h, w * 0.76, cone);
  m.rotation.z = angle;
  return m;
}

// Horizontal elliptical sections. The front half uses the matching region of the
// team sheet, with a separate metal shell around the back of each plate.
type Section = [number, number, number, number?, number?]; // height, radii, center X / Z
type Patch = [number, number, number, number]; // center X, top, half width, bottom
function shell(p: T.Object3D, c: Paint, rows: Section[], decal?: T.Material, box?: Patch) {
  const pos: number[] = [],
    uv: number[] = [],
    idx: number[] = [];
  const g = new T.BufferGeometry();
  for (let side = 0; side < 2; side++) {
    const start = idx.length,
      base = pos.length / 3;
    rows.forEach(([y, w, d, x = 0, z = 0], j) => {
      for (let i = 0; i <= 16; i++) {
        const a = (i / 16 - 0.5 + side) * Math.PI;
        pos.push(x + Math.sin(a) * w, y, z + Math.cos(a) * d);
        const v = (y - rows[0][0]) / (rows[rows.length - 1][0] - rows[0][0]);
        uv.push(
          box ? (box[0] + box[2] * Math.sin(a)) / 2048 : i / 16,
          box ? 1 - (box[3] + v * (box[1] - box[3])) / 1143 : v,
        );
        if (j && i) {
          const n = base + j * 17 + i;
          idx.push(n - 18, n - 17, n, n - 18, n, n - 1);
        }
      }
    });
    g.addGroup(start, idx.length - start, side);
  }
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  const m = new T.Mesh(g, [decal ?? paint(c), paint(c)]);
  m.castShadow = m.receiveShadow = true;
  p.add(m);
  return m;
}

export const helmets: Record<Team, Patch[]> = {
  cats: [
    [229, 268, 45, 366],
    [629, 245, 44, 354],
    [1027, 238, 47, 354],
    [1405, 270, 45, 376],
    [1808, 242, 48, 354],
  ],
  dogs: [
    [254, 355, 37, 464],
    [649, 344, 42, 448],
    [1026, 315, 41, 423],
    [1398, 357, 42, 456],
    [1791, 296, 54, 426],
  ],
};
const chests: Record<Team, Patch[]> = {
  cats: [
    [229, 402, 45, 566],
    [612, 380, 59, 550],
    [1027, 382, 68, 554],
    [1405, 407, 45, 564],
    [1804, 376, 71, 548],
  ],
  dogs: [
    [252, 475, 47, 618],
    [646, 464, 52, 606],
    [1046, 434, 62, 598],
    [1394, 467, 51, 610],
    [1794, 428, 76, 593],
  ],
};
export async function sheet(name: string) {
  const map = await new T.TextureLoader().loadAsync('assets/squad/' + name + '.webp');
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  return new T.MeshStandardMaterial({
    map,
    metalness: 0.18,
    roughness: 0.41,
    emissiveMap: map,
    emissive: 0x686868,
  });
}
export function ranger(team: Team, id: CatId, art: T.Material) {
  const i = order.indexOf(id),
    dog = team === 'dogs',
    spec = teams[team][id],
    c = spec.colorNum;
  const trim = dog ? parseInt(spec.accentHex.slice(1), 16) : [black, steel, gold, 0xffcee3, gold][i];
  const heavy = i === 4,
    slim = i === 0 || i === 3;
  const bulk = heavy ? 1.19 : slim ? 0.82 : 1;
  const root = new T.Group(),
    body = joint(root, 'Torso', 0, 1, 0);
  const head = joint(body, 'Head', 0, 0.66, 0);
  part(body, black, 0, 0.62, 0, 0.094, 0.15, 0.1);
  part(body, trim, 0, 0.579, 0, 0.144, 0.034, 0.13);
  shell(
    head,
    c,
    [
      [-0.035, 0.05, 0.075, 0, 0.03],
      [0.018, 0.105, 0.126, 0, 0.022],
      [0.1, 0.132, 0.143],
      [0.19, 0.121, 0.13],
      [0.24, 0.086, 0.105],
      [0.26, 0, 0],
    ],
    art,
    helmets[team][i],
  );
  part(head, trim, 0, 0.085, -0.119, 0.11, 0.018, 0.026);
  const plate = shell(
    body,
    c,
    [
      [0.065, 0.17, 0.117],
      [0.16, 0.161, 0.11],
      [0.31, 0.215, 0.145],
      [0.424, 0.274, 0.171],
      [0.503, 0.266, 0.14],
      [0.57, 0.137, 0.109],
    ],
    art,
    chests[team][i],
  );
  plate.scale.x = bulk;
  part(body, black, 0, 0.01, 0, 0.2 * bulk, 0.135, 0.135);
  part(body, trim, 0, 0.077, 0, 0.201 * bulk, 0.047, 0.142);
  part(body, black, 0, 0.077, 0.143, 0.072, 0.054, 0.02);
  part(body, gold, 0, 0.077, 0.158, 0.045, 0.045, 0.016);
  part(body, c, 0, 0.077, 0.17, 0.03, 0.03, 0.012);
  // Raised spine and overlapping shoulder blades on the chase-camera side.
  for (let k = 0; k < 5; k++) part(body, k === 4 ? trim : black, 0, 0.17 + k * 0.076, -0.123, 0.062, 0.049, 0.042);
  for (const s of [-1, 1]) {
    const side = s < 0 ? 'L' : 'R';
    if (dog && i >= 3) part(head, c, s * 0.13, 0.17, 0, 0.051, 0.108, 0.069).rotation.z = s * 0.38;
    else {
      spike(head, c, s * 0.1, 0.223, 0, 0.065, 0.155, -s * 0.39);
      spike(head, trim, s * 0.102, 0.224, 0.029, 0.036, 0.111, -s * 0.39);
    }
    part(body, c, s * 0.122 * bulk, 0.41, -0.114, 0.117 * bulk, 0.14, 0.055).rotation.z = -s * 0.55;
    part(body, trim, s * 0.114 * bulk, 0.4, -0.165, 0.022, 0.129, 0.014).rotation.z = -s * 0.92;
    const arm = joint(body, 'Arm' + side, s * 0.29 * bulk, 0.483, 0),
      fore = joint(arm, 'Forearm' + side, 0, -0.299, 0);
    const leg = joint(root, 'Leg' + side, s * 0.115 * bulk, 0.985, 0),
      shin = joint(leg, 'Shin' + side, 0, -0.463, 0);
    part(arm, black, 0, -0.145, 0, 0.076 * bulk, 0.191, 0.079);
    part(arm, i === 2 && !dog ? steel : c, 0, -0.151, 0.009, 0.083 * bulk, 0.119, 0.086);
    const pad = joint(arm, 'Pauldron', 0, 0, 0);
    pad.rotation.z = -s * 0.49;
    pad.scale.setScalar(bulk);
    shell(pad, trim, [
      [-0.088, 0.146, 0.146],
      [-0.05, 0.149, 0.15],
      [0.08, 0.101, 0.1],
      [0.112, 0, 0],
    ]);
    shell(pad, c, [
      [-0.06, 0.152, 0.154],
      [0.019, 0.142, 0.148],
      [0.091, 0.096, 0.115],
      [0.121, 0, 0],
    ]);
    for (const direction of [-1, 1]) {
      part(pad, trim, 0, 0.015, direction * 0.14, 0.081, 0.018, 0.01).rotation.z = s * 0.42;
      part(pad, trim, 0, 0.055, direction * 0.128, 0.053, 0.012, 0.012).rotation.z = s * 0.42;
    }
    part(fore, black, 0, -0.12, 0, 0.07, 0.195, 0.077);
    const glove = joint(fore, 'Gauntlet', 0, 0, 0);
    glove.scale.x = bulk;
    shell(glove, c, [
      [-0.28, 0.07, 0.071],
      [-0.164, 0.097, 0.1],
      [-0.06, 0.092, 0.088],
      [-0.025, 0.064, 0.065],
    ]);
    part(glove, trim, 0, -0.254, 0, 0.086, 0.033, 0.088);
    spike(glove, trim, 0, -0.15, 0.092, 0.029, 0.16, Math.PI);
    part(glove, black, 0, -0.326, 0, 0.072, 0.088, 0.079);
    for (let k = -1; k <= 1; k++) {
      part(glove, c, k * 0.035, -0.339, 0.053, 0.023, 0.049, 0.032);
      if (i === 4 || i === 0)
        spike(glove, dog ? trim : steel, k * 0.042, -0.42, 0.065, 0.021, dog && heavy ? 0.1 : 0.206, Math.PI);
    }
    if ((s === 1 && i !== 4 && i !== 0) || (i === 0 && dog)) {
      const weapon = joint(fore, 'Weapon', 0, -0.34, 0.078);
      weapon.rotation.x = i === 1 ? 0.4 : i === 2 ? 2.65 : i === 3 ? 0.38 : 1.2;
      weapon.rotation.z = i === 1 ? -0.32 : i === 2 ? 0.97 : -0.69 * s;
      if (i === 3) {
        const path = new T.CatmullRomCurve3(
          [-0.51, -0.34, 0, 0.34, 0.51].map((y, n) => new T.Vector3([0, 0.18, 0.04, 0.18, 0][n], y, 0)),
        );
        part(weapon, trim, 0, 0, 0, 1, 1, 1, new T.TubeGeometry(path, 32, 0.021, 8));
        part(weapon, steel, 0, 0, 0, 0.004, 0.52, 0.004);
      } else if (i === 1) {
        part(weapon, c, 0, 0, 0, 0.023, 0.85, 0.023, new T.CylinderGeometry(1, 1, 2, 12));
        for (const end of [-1, 1]) spike(weapon, trim, 0, end * 0.82, 0, 0.053, 0.26, end < 0 ? Math.PI : 0);
      } else {
        part(weapon, black, 0, 0, 0, 0.028, 0.22, 0.028);
        part(weapon, trim, 0, 0.153, 0, 0.155, 0.036, 0.047);
        const blade = shell(weapon, dog ? steel : gold, [
          [0.15, 0.045, 0.018],
          [0.235, 0.07, 0.025],
          [i === 0 ? 0.55 : 1.11, 0, 0],
        ]);
        if (!dog) {
          blade.material.fill(
            new T.MeshStandardMaterial({ color: gold, emissive: 0xff4100, emissiveIntensity: 0.74 }),
          );
          for (const edge of [-1, 1]) {
            spike(
              weapon,
              new T.MeshBasicMaterial({ color: 0xffef93 }),
              edge * 0.035,
              0.66,
              0.016,
              0.012,
              0.86,
              edge * 0.08,
            );
            for (let k = 0; k < 7; k++)
              spike(
                weapon,
                new T.MeshBasicMaterial({ color: k % 2 ? 0xff6100 : 0xffae10 }),
                edge * (0.068 - 0.007 * k),
                0.29 + k * 0.1,
                0,
                0.025,
                0.13,
                -edge * 0.46,
              );
          }
        }
      }
    }
    part(leg, black, 0, -0.234, 0, 0.101 * bulk, 0.29, 0.11);
    const thigh = shell(
      leg,
      c,
      [
        [-0.418, 0.077, 0.081],
        [-0.265, 0.105, 0.107],
        [-0.114, 0.12, 0.133],
        [0.018, 0.093, 0.095],
      ],
      art,
      dog
        ? ([
            [254 + s * 43, 667, 25, 817],
            [651 + s * 48, 658, 24, 792],
            [1044 + s * 58, 656, 34, 802],
            [1393 + s * 49, 659, 25, 804],
            [1791 + s * 63, 647, 40, 812],
          ][i] as Patch)
        : ([
            [228 + s * 42, 620, 26, 773],
            [607 + s * 53, 610, 34, 766],
            [1027 + s * 54, 617, 32, 747],
            [1405 + s * 39, 628, 24, 784],
            [1803 + s * 65, 619, 39, 764],
          ][i] as Patch),
    );
    thigh.scale.x = bulk;
    part(leg, trim, s * 0.086 * bulk, -0.182, 0.061, 0.023, 0.149, 0.038).rotation.z = -s * 0.15;
    part(shin, black, 0, -0.193, 0, 0.079, 0.275, 0.088);
    shell(shin, c, [
      [-0.43, 0.082, 0.081],
      [-0.31, 0.081, 0.096],
      [-0.119, 0.111, 0.121],
      [-0.04, 0.098, 0.098],
    ]);
    part(shin, trim, 0, -0.045, 0, 0.11, 0.039, 0.118);
    part(shin, black, 0, -0.01, 0.093, 0.084, 0.105, 0.046);
    part(shin, i === 2 && !dog ? steel : c, 0, -0.01, 0.108, 0.075, 0.093, 0.046);
    part(shin, trim, 0, -0.385, 0, 0.09, 0.021, 0.091);
    spike(shin, trim, 0, -0.211, 0.099, 0.039, 0.235, Math.PI);
    part(shin, c, 0, -0.43, 0.045, 0.099, 0.088, 0.177);
    part(shin, black, 0, -0.488, 0.045, 0.1, 0.034, 0.178);
    part(shin, trim, 0, -0.435, 0.166, 0.078, 0.043, 0.065);
  }
  let tail = joint(body, 'Tail', 0, 0.02, -0.12);
  for (let n = 0; n < 4; n++) {
    if (n) tail = joint(tail, 'TailSeg' + n, 0, 0, -0.175);
    part(tail, n === 3 ? trim : c, 0, 0, -0.088, dog ? 0.065 : 0.033, dog ? 0.064 : 0.036, 0.122);
  }
  return root;
}

const faces: Record<Team, Patch[]> = {
  cats: [
    [368, 264, 35, 333],
    [774, 268, 32, 333],
    [1170, 255, 42, 336],
    [1546, 270, 36, 335],
    [1958, 255, 41, 333],
  ],
  dogs: [
    [385, 238, 53, 350],
    [766, 246, 55, 353],
    [1161, 253, 46, 352],
    [1531, 243, 54, 349],
    [1932, 233, 54, 343],
  ],
};
export function companion(team: Team, id: CatId, art: T.Material, mech: boolean) {
  const dog = team === 'dogs',
    i = order.indexOf(id),
    spec = teams[team][id];
  const coat = (color: number) => new T.MeshStandardMaterial({ color, roughness: 0.84 });
  const fur = dog
    ? [0xe77c32, 0x795093, 0x49332d, 0x9296a0, 0x923437]
    : [0xf7b723, 0x819bb9, 0xdd6325, 0xffacae, 0x435548];
  const base = mech ? spec.colorNum : coat(fur[i]);
  const light = mech
    ? i === 2 || i === 4
      ? gold
      : steel
    : coat(
        dog
          ? [0xffedd0, 0xefe7ff, 0xb87538, 0xffffff, 0x532832][i]
          : [0xffedbe, 0xabc2dc, 0xffb96c, 0xffeeee, 0x798474][i],
      );
  const dark = mech ? black : coat(dog ? 0x251c24 : [0x81411a, 0x516281, 0x812408, 0xffdddd, 0x202c29][i]);
  const root = new T.Group(),
    rig = joint(root, 'Skeleton', 0, 0, 0);
  const bulk = i === 4 ? 1.26 : i === 0 ? 0.87 : 1;
  rig.scale.setScalar(mech ? 4.1 : dog ? 1.19 : 1);
  const body = joint(rig, 'Body', 0, 0.394, 0),
    head = joint(body, 'Head', 0, 0.203, 0.321);
  part(body, base, 0, 0, 0, 0.164 * bulk, 0.168 * bulk, 0.366);
  if (dog && !mech) {
    part(body, light, 0, -0.076, 0, 0.14 * bulk, 0.115 * bulk, 0.297);
    part(body, i === 2 ? dark : base, 0, 0.08, -0.056, 0.155 * bulk, 0.116 * bulk, 0.29);
  }
  part(body, light, 0, 0.02, 0.227, 0.151 * bulk, 0.193, 0.142);
  part(body, base, 0, 0.1, 0.236, 0.142 * bulk, 0.192, 0.134);
  part(body, spec.colorNum, 0, 0.116, 0.254, 0.163 * bulk, 0.045, 0.155);
  part(joint(body, 'CollarTag', 0, 0.07, 0.401), gold, 0, 0, 0, 0.04, 0.048, 0.013);
  part(body, spec.colorNum, 0, 0.07, 0.415, 0.031, 0.035, 0.009);
  head.scale.setScalar(i === 4 ? 1.15 : 1);
  shell(
    head,
    base,
    [
      [-0.111, 0.04, 0.062],
      [-0.068, 0.122, 0.134, 0, 0.013],
      [0.008, 0.157, 0.151, 0, 0.024],
      [0.083, 0.145, 0.135],
      [0.137, 0.093, 0.094],
      [0.145, 0, 0],
    ],
    art,
    mech
      ? dog
        ? ([
            [373, 212, 41, 304],
            [779, 215, 43, 303],
            [1170, 209, 42, 300],
            [1550, 219, 43, 306],
            [1962, 220, 42, 306],
          ][i] as Patch)
        : helmets.cats[i]
      : faces[team][i],
  );
  if (dog || mech) {
    part(
      head,
      i >= 2 && i !== 3 ? dark : light,
      0,
      -0.043,
      0.159,
      i === 4 ? 0.11 : 0.07,
      0.059,
      i === 4 ? 0.055 : 0.089,
    );
    part(head, black, 0, -0.018, i === 4 ? 0.21 : 0.244, 0.041, 0.028, 0.025);
    part(head, mech ? steel : dark, 0, -0.069, 0.182, 0.057, 0.005, 0.058);
  }
  for (const s of [-1, 1]) {
    const ear = joint(head, s < 0 ? 'EarL' : 'EarR', s * 0.1, 0.091, 0);
    if (dog && i > 2) part(ear, dark, s * 0.047, -0.014, 0, 0.059, 0.107, 0.067).rotation.z = s * 0.3;
    else {
      spike(ear, base, 0, 0.049, 0, 0.069, 0.166, -s * 0.31);
      spike(ear, mech ? light : coat(0xb36a68), 0, 0.05, 0.028, 0.041, 0.113, -s * 0.31);
    }
    if (!dog && i !== 1)
      for (let k = 0; k < 6; k++) {
        const z = (k - 2.5) * 0.083,
          r = Math.sqrt(1 - (z / 0.366) ** 2);
        part(
          body,
          dark,
          s * 0.12 * r * bulk,
          0.071 * bulk,
          z,
          0.037 * r * bulk,
          0.115 * r * bulk,
          0.014,
        ).rotation.z = s * 0.59;
      }
    if (mech) {
      part(head, black, 0, 0.037, 0.14, 0.155, 0.058, 0.04);
      part(
        head,
        new T.MeshBasicMaterial({ color: 0x69edff }),
        s * 0.065,
        0.038,
        0.176,
        0.056,
        0.014,
        0.012,
      ).rotation.z = s * 0.24;
      const gun = joint(body, s < 0 ? 'ShoulderCannon' : 'ShoulderMortarL', s * 0.123, 0.207, -0.072);
      part(gun, dark, 0, 0, 0, 0.073, 0.074, 0.208);
      part(gun, light, 0, 0, 0.128, 0.067, 0.067, 0.066);
      part(gun, black, 0, 0, 0.179, 0.047, 0.047, 0.027);
      for (let k = 0; k < 4; k++) part(body, base, 0, 0.119, -0.229 + k * 0.094, 0.179 * bulk, 0.098, 0.071);
      if (i === 3) {
        const wing = joint(body, s < 0 ? 'WingL' : 'WingR', s * 0.133, 0.112, 0);
        for (let k = 0; k < 3; k++)
          spike(wing, k === 1 ? light : base, s * 0.226, 0.102, -k * 0.089, 0.075, 0.56, -s * 1.11);
      }
    }
    for (const f of [1, -1]) {
      const name = 'Leg' + (f > 0 ? 'F' : 'B') + (s < 0 ? 'L' : 'R');
      const leg = joint(rig, name, s * 0.117 * bulk, 0.361, f * 0.212);
      const lower = joint(leg, name + '_Lower', 0, -0.171, 0);
      part(leg, base, 0, -0.035, 0, 0.077 * bulk, 0.153, 0.091);
      part(lower, mech ? dark : base, 0, -0.065, -0.01, 0.049 * bulk, 0.129, 0.054);
      part(lower, light, 0, -0.15, 0.018, 0.057 * bulk, 0.045, 0.083);
      for (let k = -1; k <= 1; k++)
        part(lower, light, k * 0.031 * bulk, -0.162, 0.077, 0.022 * bulk, 0.029, 0.035);
      if (mech) {
        part(leg, light, s * 0.066, 0, 0, 0.036, 0.085, 0.086);
        part(leg, black, s * 0.093, 0, 0, 0.017, 0.054, 0.054);
        part(lower, base, 0, -0.071, 0, 0.072, 0.083, 0.075);
        for (let j = -1; j <= 1; j++)
          spike(lower, steel, j * 0.037, -0.155, 0.088, 0.017, 0.079).rotation.x = 1.72;
      }
    }
  }
  let tail = joint(body, 'Tail', 0, 0.04, -0.308);
  for (let k = 0; k < 4; k++) {
    if (k) tail = joint(tail, 'TailSeg' + k, 0, 0, -0.131);
    tail.rotation.x = dog && i === 0 ? 1.24 : dog ? -0.13 : k === 0 ? 0.52 : 0.39;
    const r = dog && i !== 4 ? 0.066 : 0.037;
    part(tail, k === 3 ? light : base, 0, 0, -0.067, r, r, 0.104);
    if (!dog) part(tail, dark, 0, 0, -0.073, r * 1.04, r * 1.04, 0.022);
  }
  return root;
}

export function titan(team: Team, art: T.Material) {
  const dog = team === 'dogs',
    root = new T.Group(),
    body = joint(root, 'Torso', 0, 5.45, 0);
  const main = teams[team].red.colorNum;
  const head = joint(body, 'Head', 0, 4.49, 0);
  shell(
    head,
    main,
    [
      [-0.23, 0.41, 0.46],
      [0.21, 0.69, 0.67],
      [0.81, 0.74, 0.68],
      [1.25, 0.58, 0.56],
      [1.41, 0, 0],
    ],
    art,
    dog ? [1020, 249, 77, 408] : [1027, 263, 71, 426],
  );
  part(body, black, 0, 0.29, 0, 1.99, 1.09, 1.19);
  part(body, gold, 0, 0.54, 0, 2.04, 0.41, 1.24);
  shell(
    body,
    main,
    [
      [0.53, 1.31, 1],
      [1.6, 1.55, 1.06],
      [2.91, 2.46, 1.36],
      [3.64, 2.28, 1.22],
      [4.19, 1.11, 0.88],
    ],
    art,
    dog ? [472, 286, 89, 507] : [484, 285, 91, 513],
  );
  shell(
    joint(body, 'Backpack', 0, 2.48, -1),
    main,
    [
      [-1.6, 1, 0.37],
      [0.7, 1.65, 0.88],
      [1.6, 1, 0.59],
    ],
    art,
    dog ? [1607, 279, 89, 496] : [1593, 284, 83, 500],
  ).rotation.y = Math.PI;
  for (const s of [-1, 1]) {
    const side = s < 0 ? 'L' : 'R',
      a = teams[team][s < 0 ? 'yellow' : 'pink'].colorNum,
      l = teams[team][s < 0 ? 'blue' : 'green'].colorNum;
    spike(head, gold, s * 0.54, 1.14, 0, 0.227, 0.916, -s * 0.29);
    const arm = joint(body, 'Arm' + side, s * 2.82, 3.55, 0),
      fore = joint(arm, 'Forearm' + side, s * 0.24, -2.08, 0);
    const leg = joint(root, 'Leg' + side, s * 1.28, 5.15, 0),
      shin = joint(leg, 'Shin' + side, 0, -2.28, 0);
    part(arm, steel, 0, -1, 0, 0.69, 1.51, 0.74);
    shell(
      arm,
      a,
      [
        [-1, 0.84, 0.86],
        [0, 1.24, 1.23],
        [0.82, 0.99, 0.96],
        [1.11, 0, 0],
      ],
      art,
      [s < 0 ? 267 : 710, 262, 74, 393],
    );
    part(fore, black, 0, 0, 0, 0.72, 0.82, 0.75);
    shell(fore, a, [
      [-2.23, 0.76, 0.72],
      [-1.33, 1, 1],
      [-0.24, 0.78, 0.83],
    ]);
    part(fore, a, 0, -2.39, 0, 0.77, 0.74, 0.76);
    for (let k = -1; k <= 1; k++) spike(fore, steel, k * 0.36, -2.94, 0.44, 0.177, 0.79, Math.PI);
    part(leg, steel, 0, -1, 0, 1.01, 1.66, 1.05);
    part(leg, main, 0, -0.38, 0, 1.11, 0.92, 1.13);
    part(shin, black, 0, -1, 0, 0.94, 1.76, 0.98);
    shell(
      shin,
      l,
      [
        [-2.55, 1.1, 1.05],
        [-1.51, 0.9, 1],
        [-0.35, 1.14, 1.12],
        [0.36, 0.83, 0.91],
      ],
      art,
      [s < 0 ? 363 : 617, 727, 47, 977],
    );
    part(shin, l, 0, -2.41, 0.51, 1.14, 0.55, 1.58);
    for (let k = -1; k <= 1; k++) spike(shin, steel, k * 0.59, -2.5, 1.94, 0.216, 0.86).rotation.x = 1.91;
    const wing = joint(body, 'Wing' + side, s * 1.48, 3.65, -1.56);
    part(wing, black, 0, 0, 0, 0.67, 0.86, 0.66);
    for (let k = 0; k < 3; k++) spike(wing, a, s * (0.9 + k * 0.39), -0.91, -0.31 * k, 0.44, 3.74, -s * 2.38);
  }
  return root;
}
export async function buildSquad(team: Team) {
  const [armor, face, metal, giant] = await Promise.all([
    sheet(team === 'cats' ? 'cat-armor' : 'dog-armor'),
    sheet(team),
    sheet(team === 'cats' ? 'cat-armor' : 'dog-mech'),
    sheet(team === 'cats' ? 'cat-titan' : 'dog-titan'),
  ]);
  const all = (make: (id: CatId) => T.Group) =>
    Object.fromEntries(CAT_ORDER.map((id) => [id, make(id)])) as Record<CatId, T.Group>;
  return {
    armorMap: armor.map!,
    heroes: all((id) => ranger(team, id, armor)),
    kitties: all((id) => companion(team, id, face, false)),
    mechs: all((id) => companion(team, id, metal, true)),
    giant: titan(team, giant),
  };
}
