import { useEffect, useRef, type CSSProperties } from "react";

const vertex = `
  attribute vec2 pos;
  varying vec2 uv;
  void main(){ gl_Position=vec4(pos,0.,1.); uv=vec2((pos.x+1.)*.5,(1.-pos.y)*.5); }
`;
const fragment = `
  precision highp float;
  varying vec2 uv;
  uniform float t;
  uniform sampler2D scenery;
  uniform sampler2D masks;
  void main(){
    vec3 zones=texture2D(masks,uv).rgb;
    vec2 q=uv;
    float wind=t*2.4;
    float s=wind+uv.x*38.+uv.y*13.;
    q.y+=zones.r*(.0068*sin(s)+.0024*cos(2.3*s-uv.x*19.+t*.4));
    q.x+=zones.r*.0026*sin(s*1.24+.3);
    float flag=t*2.8-uv.x*39.+uv.y*8.;
    q.x+=zones.g*(.004*sin(flag)+.0016*sin(flag*1.7+uv.y*28.));
    q.y+=zones.g*.0078*cos(flag*1.27+uv.y*4.);
    float water=uv.y*65.-t*7.+sin(uv.x*344.);
    q.y+=zones.b*.0075*sin(water);
    q.x+=zones.b*.0011*cos(uv.y*120.-t*2.);
    vec3 rgb=texture2D(scenery,q).rgb;
    rgb+=vec3(.048,.076,.092)*zones.b*(sin(water)+sin(water*2.+uv.x*313.));
    float dist=abs(uv.x-.7537);
    float beacon=exp(-dist*200.)*(1.-smoothstep(.294,.315,uv.y));
    rgb+=beacon*vec3(.14,.44,.73)*(.5+.4*sin(t*2.4)+.3*cos(t*4.+uv.y*36.));
    gl_FragColor=vec4(rgb,1.);
  }
`;

// The same still is underneath the canvas. With WebGL disabled, the CSS layers
// and the full cutscene continue to work without showing a blank loading screen.
function wind(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext("webgl", { alpha: true, depth: false, antialias: false, powerPreference: "low-power" });
  if (!gl) return;
  const program = gl.createProgram();
  if (!program) return;
  const shaders = [gl.VERTEX_SHADER, gl.FRAGMENT_SHADER].map((type, i) => {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, i ? fragment : vertex);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    return shader;
  });
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
  gl.useProgram(program);
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 3,-1, -1,3]), gl.STATIC_DRAW);
  const attr = gl.getAttribLocation(program, "pos");
  gl.enableVertexAttribArray(attr);
  gl.vertexAttribPointer(attr, 2, gl.FLOAT, false, 0, 0);
  const time = gl.getUniformLocation(program, "t");
  let loaded = 0, raf = 0, disposed = false, then = 0;
  const draw = (ms: number) => {
    if (disposed) return;
    if (ms - then > 32) {
      gl.uniform1f(time, (ms / 1000) % 4096);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      then = ms;
    }
    raf = requestAnimationFrame(draw);
  };
  const textures = ["valley.webp", "wind.png"].map((filename, i) => {
    const tex = gl.createTexture();
    const picture = new Image();
    picture.onload = () => {
      if (disposed) return;
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, picture);
      gl.uniform1i(gl.getUniformLocation(program, i ? "masks" : "scenery"), i);
      if (++loaded === 2) raf = requestAnimationFrame(draw);
    };
    picture.src = `/eternia/${filename}`;
    return tex;
  });
  return () => {
    disposed = true;
    cancelAnimationFrame(raf);
    gl.deleteBuffer(buffer);
    textures.forEach(tex => gl.deleteTexture(tex));
    shaders.forEach(shader => gl.deleteShader(shader));
    gl.deleteProgram(program);
  };
}

export function LivingVista({ effects }: { effects: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const current = canvas.current;
    if (!current || !effects || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const dispose = wind(current);
    return () => { dispose?.(); };
  }, [effects]);
  return <div className="vista" aria-hidden="true">
    <div className="camera-rig">
      <div className="backdrop-art">
        {effects && <canvas ref={canvas} width="1672" height="941"/>}
        <i className="magic-source"/>
        <div className="beacon-flare"/>
        <div className="mist-bed"/>
        <div className="sunbeams"/>
        <span className="cinema-storm"/>
      </div>
    </div>
    <div className="edge-shadow"/>
    {effects && <div className="fireflies">{Array.from({ length: 48 }, (_, i) => <i key={i} style={{
      "--p": `${(i * 37.21 + 7) % 102 - 3}%`, "--q": `${(i * 67.91 + 4) % 93}%`, "--drift": `${(i * 137) % 150 - 35}px`,
      "--speed": `${7 + (i * 7.9) % 8}s`, "--delay": `${-((i * 117) % 169) / 9}s`, "--radius": `${1.4 + (i * 5) % 4}px`,
    } as CSSProperties}/>)}</div>}
  </div>;
}

export function Wordmark() {
  return <h1 className="eternal-logo" aria-label="Eternia — Forgotten Realms">
    <span className="logo-shade" aria-hidden="true"/>
    <span className="logo-sigil" aria-hidden="true"/>
    <span className="logo-wings" aria-hidden="true"/>
    <span className="logo-letters" aria-hidden="true"><i/><i/><i/></span>
    <span className="logo-subtitle"><i/>Forgotten Realms<i/></span>
  </h1>;
}
