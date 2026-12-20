import * as T from 'three';
import { activateTeam, order, teams, type Team, type buildSquad } from './squad';
import { animateCharacterModel } from './models';
import type { CatId, FormMode } from './types';
import './hangar.css';

type Squad = Awaited<ReturnType<typeof buildSquad>>;
type View = FormMode | 'giant';
const forms: View[] = ['kitty', 'hero', 'mech', 'giant'];
const portraits = {
  cats: [
    [229, 312],
    [628, 295],
    [1027, 291],
    [1403, 313],
    [1809, 297],
  ],
  dogs: [
    [254, 407],
    [649, 395],
    [1024, 372],
    [1396, 411],
    [1793, 355],
  ],
};
export class Hangar {
  team: Team = 'cats';
  id: CatId = 'red';
  form: View = 'hero';
  private scene = new T.Scene();
  private cam = new T.PerspectiveCamera(32, 1, 0.05, 60);
  private turntable = new T.Group();
  private model!: T.Group;
  private area: HTMLElement;
  private yaw = 0;
  private accent = new T.Color();
  private panel = document.createElement('section');
  private lights = new T.Group();
  constructor(
    private squads: Record<Team, Squad>,
    environment: T.Texture | null,
  ) {
    const panel = this.panel;
    panel.className = 'hangar';
    panel.innerHTML = `
      <div class="teams"><button>Power Cats</button><button>Power Dogs</button></div>
      <div class="turn" aria-label="Drag to rotate"></div>
      <div class="selection">
        <div class="identity" aria-live="polite"><b></b><span></span></div>
        <div class="faces">${order.map(() => '<button></button>').join('')}</div>
        <div class="forms"><button>Animal</button><button>Armor</button><button>Zord</button><button>Titan</button></div>
      </div>`;
    document.querySelector('.title-shell')!.append(panel);
    this.area = panel.querySelector('.turn')!;
    let last = 0;
    this.area.onpointerdown = (e) => {
      this.area.setPointerCapture(e.pointerId);
      last = e.clientX;
    };
    this.area.onpointermove = (e) => {
      if (this.area.hasPointerCapture(e.pointerId)) {
        this.yaw += (e.clientX - last) * 0.014;
        last = e.clientX;
      }
    };
    panel.querySelectorAll<HTMLButtonElement>('.teams button').forEach(
      (b, i) =>
        (b.onclick = () => {
          this.selectTeam(i ? 'dogs' : 'cats');
        }),
    );
    panel.querySelectorAll<HTMLButtonElement>('.faces button').forEach(
      (b, i) =>
        (b.onclick = () => {
          this.id = order[i];
          if (this.form === 'giant') this.form = 'hero';
          this.show();
        }),
    );
    panel.querySelectorAll<HTMLButtonElement>('.forms button').forEach(
      (b, i) =>
        (b.onclick = () => {
          this.form = forms[i];
          this.show();
        }),
    );
    this.scene.environment = environment;
    this.scene.environmentIntensity = 0.52;
    this.scene.background = new T.Color(0x080f20);
    this.scene.add(this.turntable, this.lights, new T.HemisphereLight(0xc8eaff, 0x9890ad, 1.05));
    for (const [color, intensity, x, y, z] of [
      [0xffead4, 2.15, -3, 5, 4],
      [0x68caff, 4, 3, 2, -3],
      [0xffac61, 2, -4, 1, -2],
    ]) {
      const light = new T.DirectionalLight(color, intensity);
      light.position.set(x, y, z);
      this.scene.add(light);
    }
    const wall = new T.Mesh(
      new T.PlaneGeometry(30, 18),
      new T.ShaderMaterial({
        uniforms: { accent: { value: this.accent } },
        vertexShader:
          'varying vec2 p;void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
        fragmentShader: `varying vec2 p;uniform vec3 accent;
      void main(){
        float r=length(p);
        vec3 col=vec3(.026,.055,.105)+vec3(.14,.24,.34)*exp(-r*r*.12);
        col+=accent*.22*exp(-r*r*.18);
        col+=vec3(.12,.23,.32)*smoothstep(.987,1.,cos(p.x*3.2))*.38;
        col+=vec3(.26,.46,.58)*(1.-smoothstep(.0,.018,abs(r-2.05)));
        col+=vec3(.28,.58,.8)*exp(-abs(r-2.05)*18.)*.25;
        gl_FragColor=vec4(col,1.);
      }`,
      }),
    );
    wall.position.set(0, 1, -3);
    this.scene.add(wall);
    const base = new T.Mesh(
      new T.CylinderGeometry(1.52, 1.61, 0.16, 80),
      new T.MeshStandardMaterial({ color: 0x101b2c, metalness: 0.36, roughness: 0.64 }),
    );
    base.position.y = -0.085;
    this.scene.add(base);
    const shadow = new T.Mesh(
      new T.PlaneGeometry(2.45, 1.65),
      new T.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        vertexShader:
          'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
        fragmentShader:
          'varying vec2 v;void main(){gl_FragColor=vec4(.0,.01,.04,.91*(1.-smoothstep(0.,.5,distance(v,vec2(.5)))));}',
      }),
    );
    shadow.rotation.x = -Math.PI / 2;
    this.scene.add(shadow);
    for (let i = 0; i < 12; i++) {
      const ring = new T.Mesh(
        new T.RingGeometry(1.37, 1.4, 12, 1, (i * Math.PI) / 6, 0.46),
        new T.MeshBasicMaterial({ color: 0x8cdfff }),
      );
      ring.rotation.x = -Math.PI / 2;
      this.lights.add(ring);
    }
    this.show();
  }
  selectTeam(team: Team) {
    this.team = team;
    this.show();
  }
  private show() {
    const { team, id, form, panel } = this,
      s = teams[team][id],
      models = this.squads[team];
    activateTeam(team);
    this.turntable.clear();
    const group = jointForView(models, form, id);
    this.model = group.clone();
    this.turntable.add(this.model);
    this.yaw = form === 'hero' ? -0.34 : form === 'giant' ? -0.22 : -0.78;
    const size = { hero: 1, kitty: team === 'dogs' ? 1.69 : 1.94, mech: 0.45, giant: 0.165 }[form];
    this.turntable.scale.setScalar(size);
    this.accent.set(s.colorNum);
    panel.querySelector('b')!.textContent = form === 'giant' ? 'Power Titan' : s.name;
    panel.querySelector('.identity span')!.textContent =
      form === 'hero' ? s.weaponName : form === 'mech' ? s.mechName : form === 'giant' ? 'Combined form' : s.role;
    panel.querySelectorAll<HTMLButtonElement>('.faces button').forEach((b, i) => {
      const [x, y] = portraits[team][i],
        width = team === 'cats' ? 149 : 139;
      b.style.backgroundImage = 'url(assets/squad/' + (team === 'cats' ? 'cat' : 'dog') + '-armor.webp)';
      b.style.backgroundSize = 204800 / width + '% auto';
      b.style.backgroundPosition =
        ((x - width / 2) / (2048 - width)) * 100 + '% ' + ((y - width / 2) / (1143 - width)) * 100 + '%';
      b.setAttribute('aria-label', teams[team][order[i]].name);
    });
    for (const [key, index] of [
      ['teams', team === 'cats' ? 0 : 1],
      ['faces', order.indexOf(id)],
      ['forms', forms.indexOf(form)],
    ] as const) {
      panel
        .querySelectorAll('.' + key + ' button')
        .forEach((b, i) => b.setAttribute('aria-pressed', String(i === index)));
    }
  }
  render(renderer: T.WebGLRenderer, t: number) {
    const { width, height, left, top } = this.area.getBoundingClientRect();
    if (!width || !height) return;
    const h = Math.max(1, innerHeight);
    const distance = Math.max(4.1, (4.25 * height) / width);
    this.cam.position.set(0, 1.37, distance);
    this.cam.lookAt(0, 1, 0);
    this.cam.setViewOffset(
      innerWidth,
      h,
      innerWidth / 2 - left - width / 2,
      h / 2 - top - height / 2,
      innerWidth,
      h,
    );
    this.cam.zoom = height / h;
    this.cam.updateProjectionMatrix();
    this.turntable.rotation.y = this.yaw + 0.09 * Math.sin(t * 0.8);
    this.lights.rotation.y = t * 0.18;
    animateCharacterModel(this.model, this.form, t, 0, 0, true, 0, false, this.id);
    renderer.setViewport(0, 0, innerWidth, h);
    renderer.render(this.scene, this.cam);
  }
}
function jointForView(s: Squad, form: View, id: CatId) {
  return form === 'giant'
    ? s.giant
    : form === 'hero'
      ? s.heroes[id]
      : form === 'kitty'
        ? s.kitties[id]
        : s.mechs[id];
}
