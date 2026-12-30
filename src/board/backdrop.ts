/** Dithered pixel field behind the whole app. Ripples spread from clicks and captures. */
import type { Palette } from './palettes'

const FS = `precision mediump float; uniform vec2 res; uniform float t; uniform vec3 bg, hot; uniform vec4 rip[6];
float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ return n(p)*.55+n(p*2.1+7.)*.3+n(p*4.3+13.)*.15; }
float b2(vec2 a){ a=floor(a); return fract(a.x/2.+a.y*a.y*.75); }
float bayer(vec2 a){ return b2(.25*a)*.0625+b2(.5*a)*.25+b2(a); }
void main(){
  vec2 q=floor(gl_FragCoord.xy), p=q/res.y; float asp=res.x/res.y;
  float v=fbm(p*3.+vec2(t*.05,-t*.035))*1.15-.62;
  float edge=distance(p,vec2(asp*.5,.5))/length(vec2(asp*.5,.5)); v+=edge*.42-.16;
  for(int i=0;i<6;i++){ if(rip[i].w<=0.) continue; float a=t-rip[i].z; float d=distance(p,rip[i].xy); v=max(v,rip[i].w*exp(-pow((d-a*.55)*13.,2.))*exp(-a*1.7)); }
  float on=step(bayer(q),v);
  gl_FragColor=vec4(mix(bg,mix(bg,hot,.34+.4*smoothstep(.3,.9,v)),on),1.);
}`

export class Backdrop {
  private gl: WebGLRenderingContext | null
  private u: Record<string, WebGLUniformLocation | null> = {}
  private rip = new Float32Array(24)
  private next = 0
  private raf = 0
  private start = performance.now()
  private drawn = 0
  animate = true
  constructor(private c: HTMLCanvasElement) {
    const gl = (this.gl = c.getContext('webgl', { antialias: false, alpha: false }))
    if (!gl) return
    const sh = (type: number, src: string) => { const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s); return s }
    const p = gl.createProgram()!
    gl.attachShader(p, sh(gl.VERTEX_SHADER, 'attribute vec2 a; void main(){ gl_Position=vec4(a,0,1); }')); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FS))
    gl.linkProgram(p); gl.useProgram(p)
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
    gl.enableVertexAttribArray(0); gl.bindAttribLocation(p, 0, 'a'); gl.vertexAttribPointer(gl.getAttribLocation(p, 'a'), 2, gl.FLOAT, false, 0, 0)
    for (const k of ['res', 't', 'bg', 'hot', 'rip']) this.u[k] = gl.getUniformLocation(p, k)
    this.size(); addEventListener('resize', this.size)
    document.addEventListener('visibilitychange', () => { if (!document.hidden) this.loop(0) })
  }
  private size = () => {
    this.c.width = Math.ceil(innerWidth / 4); this.c.height = Math.ceil(innerHeight / 4)
    this.gl?.viewport(0, 0, this.c.width, this.c.height); this.draw()
  }
  paint(p: Palette) {
    if (!this.gl) return
    const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as [number, number, number]
    this.gl.uniform3f(this.u.bg, ...rgb(p.bg)); this.gl.uniform3f(this.u.hot, ...rgb(p.hot)); this.draw(); this.loop(0)
  }
  ripple(x: number, y: number, power = 1) {
    if (!this.animate) return
    this.rip.set([x / innerHeight, 1 - y / innerHeight, (performance.now() - this.start) / 1000, power], (this.next++ % 6) * 4)
    this.loop(0)
  }
  private draw() {
    const gl = this.gl
    if (!gl) return
    gl.uniform2f(this.u.res, this.c.width, this.c.height); gl.uniform1f(this.u.t, (performance.now() - this.start) / 1000); gl.uniform4fv(this.u.rip, this.rip)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }
  private loop = (now: number) => {
    cancelAnimationFrame(this.raf)
    if (now - this.drawn > 45 || !now) { this.drawn = now; this.draw() }
    if (this.animate && !document.hidden) this.raf = requestAnimationFrame(this.loop)
  }
}
let instance: Backdrop | null = null
export const mountBackdrop = (c: HTMLCanvasElement) => (instance ??= new Backdrop(c))
export const backdrop = () => instance
