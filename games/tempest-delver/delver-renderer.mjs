import { hasCell } from './delver-model.mjs';

const vertex = `
attribute vec3 position, color;
attribute vec2 uv;
uniform vec4 camera;
uniform vec2 lens;
varying vec3 world, tint;
varying vec2 tile;
varying float depth;
void main(){
  vec3 delta=position-vec3(camera.x,1.25,camera.y);
  depth=delta.x*camera.z-delta.z*camera.w;
  float side=delta.x*camera.w+delta.z*camera.z;
  gl_Position=vec4(side*lens.x,delta.y*lens.y,depth*1.004-.10,depth);
  world=position; tint=color; tile=uv;
}`;
const fragment = `
precision mediump float;
varying vec3 world,tint;
varying vec2 tile;
varying float depth;
uniform vec4 camera;
uniform vec3 fog, glow;
uniform float time;
void main(){
  vec2 brick=vec2(tile.x*2.0+mod(floor(tile.y*4.0),2.0)*.5,tile.y*4.0);
  vec2 edge=min(fract(brick),1.0-fract(brick));
  float joint=smoothstep(.009,.05,min(edge.x,edge.y));
  float grain=sin(world.x*39.0+world.y*48.0+sin(world.z*37.0))*.035;
  float torch=.84/(1.0+.18*depth*depth);
  vec2 grid=mod(world.xz+1.0,4.0)-2.0;
  float lantern=(.38+sin(time*3.5+floor(world.x)*2.0)*.04)/(1.0+dot(grid,grid));
  vec3 lit=tint*(.34+torch+grain)*mix(.50,1.0,joint)+glow*lantern;
  if(max(max(tint.r,tint.g),tint.b)>.78) lit=tint*(.83+grain);
  gl_FragColor=vec4(mix(lit,fog,smoothstep(2.2,15.0,depth)),1.0);
}`;
const palettes = [
  {stone:[.24,.43,.42],floor:[.18,.32,.32],fog:[.025,.075,.09],glow:[.18,.85,.74],crystal:[.32,.97,.87]},
  {stone:[.44,.33,.28],floor:[.30,.23,.23],fog:[.09,.046,.039],glow:[1,.44,.15],crystal:[1,.57,.19]},
  {stone:[.33,.28,.49],floor:[.23,.19,.34],fog:[.055,.039,.11],glow:[.59,.43,1],crystal:[.68,.56,1]}
];
const doorColors = {fight:[1,.32,.25],cache:[1,.77,.28],altar:[.3,.94,.89],shop:[1,.52,.18],boss:[.77,.46,1]};
const effects = {strike:[1,.9,.51],blade:[.39,.93,1],feed:[.9,.42,1],guard:[.35,1,.71],potion:[1,.51,.69]};

function quad(out,a,b,c,d,color) {
  for (const [p,u,v] of [[a,0,0],[b,1,0],[c,1,1],[a,0,0],[c,1,1],[d,0,1]]) out.push(...p,...color,u,v);
}
function shard(out,x,y,z,r,h,color,angle=0) {
  const ring=Array.from({length:4},(_,i)=>{
    const theta=angle+i*Math.PI/2;
    return [x+Math.cos(theta)*r,y,z+Math.sin(theta)*r];
  });
  for (let i=0;i<4;i++) {
    const shade=color.map(v=>v*(1-i*.11));
    for (const p of [ring[i],ring[(i+1)%4],[x,y+h,z],ring[(i+1)%4],ring[i],[x,y-h,z]]) out.push(...p,...shade,.4,.4);
  }
}
function mesh(floor,palette) {
  const data=[];
  for (const {x,z} of floor.cells) {
    const shade=.85+((x*17+z*31)%11)*.022;
    const a=[x,0,z],b=[x+1,0,z],c=[x+1,0,z+1],d=[x,0,z+1];
    const tall=([x,,z])=>[x,2.65,z];
    quad(data,a,b,c,d,palette.floor.map(v=>v*shade));
    quad(data,tall(a),tall(b),tall(c),tall(d),palette.floor.map(v=>v*.54));
    for (const [dx,dz,p,q] of [[0,-1,a,b],[1,0,b,c],[0,1,c,d],[-1,0,d,a]]) {
      if (!hasCell(floor,x+dx,z+dz)) {
        quad(data,p,q,tall(q),tall(p),palette.stone.map(v=>v*(dx ? .78 : 1)*shade));
        if ((x*3+z)%5===0) {
          const lx=x+.5+dx*.43,lz=z+.5+dz*.43;
          shard(data,lx,1.53,lz,.11,.24,palette.crystal,.7);
        }
      }
    }
  }
  if (floor.doors.length) {
    for (const side of [-1,1]) {
      const x=floor.spawn.x+side*.72;
      shard(data,x,1.48,10.02,.15,.27,palette.crystal,.65);
      shard(data,x,1.10,10.04,.08,.14,palette.glow,.65);
    }
  }
  for (const door of floor.doors) {
    const x=door.x+.5,z=door.z+.09,color=doorColors[door.kind];
    for (const edge of [-.42,.42]) {
      const p=x+edge;
      quad(data,[p-.052,0,z],[p+.052,0,z],[p+.052,2,z],[p-.052,2,z],color);
      shard(data,p,1.73,z+.05,.10,.22,color);
    }
    quad(data,[x-.47,2,z],[x+.47,2,z],[x+.47,2.11,z],[x-.47,2.11,z],color);
    quad(data,[x-.41,0,z+.02],[x+.41,0,z+.02],[x+.41,2,z+.02],[x-.41,2,z+.02],color.map(v=>v*.23));
    shard(data,x,1.24,z+.12,.19,.32,color,.75);
    quad(data,[x-.34,.012,z+.15],[x+.34,.012,z+.15],[x+.34,.012,z+.77],[x-.34,.012,z+.77],color.map(v=>v*.6));
  }
  return new Float32Array(data);
}

export function createRenderer(canvas) {
  const gl=canvas.getContext('webgl',{alpha:false, antialias:false, powerPreference:'low-power'});
  if (!gl || gl.isContextLost() || gl.getParameter(gl.MAX_VERTEX_ATTRIBS)<3 || !gl.getParameter(gl.DEPTH_BITS)) throw new Error('WebGL unavailable');
  const program=gl.createProgram();
  for (const [type,source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]) {
    const shader=gl.createShader(type);
    gl.shaderSource(shader,source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw new Error('Shader compilation failed');
    gl.attachShader(program,shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program,gl.LINK_STATUS)) throw new Error('Shader linking failed');
  gl.useProgram(program);
  gl.enable(gl.DEPTH_TEST);
  const terrain=gl.createBuffer(), props=gl.createBuffer();
  if (!terrain || !props) throw new Error('WebGL buffers unavailable');
  const attributes=[['position',3,0],['color',3,12],['uv',2,24]].map(([name,size,offset])=>[gl.getAttribLocation(program,name),size,offset]);
  const uniforms=Object.fromEntries(['camera','lens','fog','glow','time'].map(name=>[name,gl.getUniformLocation(program,name)]));
  let palette, count;
  function draw(buffer,vertices) {
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    for (const [location,size,offset] of attributes) {
      gl.enableVertexAttribArray(location);
      gl.vertexAttribPointer(location,size,gl.FLOAT,false,32,offset);
    }
    gl.drawArrays(gl.TRIANGLES,0,vertices);
  }
  return {
    load(floor,zone) {
      palette=palettes[zone] ?? palettes[0];
      const data=mesh(floor,palette);
      count=data.length/8;
      gl.bindBuffer(gl.ARRAY_BUFFER,terrain);
      gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);
      if (gl.getError()!==gl.NO_ERROR) throw new Error('WebGL upload failed');
    },
    verify() {
      if (gl.isContextLost() || gl.getError()!==gl.NO_ERROR) throw new Error('WebGL draw failed');
    },
    paint(pose,run,time,hit,guide) {
      const scale=Math.min(devicePixelRatio || 1,1.5,960/Math.max(1,canvas.clientWidth));
      const width=Math.max(1,Math.round(canvas.clientWidth*scale));
      const height=Math.max(1,Math.round(canvas.clientHeight*scale));
      if (canvas.width!==width || canvas.height!==height) {
        canvas.width=width;
        canvas.height=height;
      }
      gl.viewport(0,0,width,height);
      gl.clearColor(...palette.fog,1);
      gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      gl.uniform4f(uniforms.camera,pose.x,pose.z,Math.sin(pose.yaw),Math.cos(pose.yaw));
      gl.uniform2f(uniforms.lens,1.57*height/width,1.57);
      gl.uniform3fv(uniforms.fog,palette.fog);
      gl.uniform3fv(uniforms.glow,palette.glow);
      gl.uniform1f(uniforms.time,time);
      draw(terrain,count);
      const data=[], bob=Math.sin(time*3)*.06;
      if (run?.enemy && ['fight','boss','lost'].includes(run.mode)) {
        const boss=run.mode==='boss', size=boss?1:.72;
        const p=hit ? hit.elapsed/.56 : 0;
        const z=9.5+(p>.60 ? Math.sin(Math.PI*(p-.60)/.40)*1.4 : 0);
        const color=p>.15&&p<.53 ? effects[hit.move] : palette.crystal;
        const name=run.enemy.name;
        const winged=/Griffin|Echo/.test(name), armored=/Gargoyle|Colossus/.test(name);
        shard(data,7.5,1.12+bob,z,size*(armored?.68:.54),size*.74,color,armored?.76:time*.42);
        shard(data,7.5,1.51+bob,z+.30,size*.29,size*.35,color,.7);
        for (const side of [-1,1]) {
          const x=7.5+side*size*.63;
          if (winged) {
            const tip=1.56+bob+Math.sin(time*4)*.23;
            quad(data,[x,1.13+bob,z],[x+side*size*.79,tip,z-.29],[x+side*size*.55,.75+bob,z-.35],[x,.83+bob,z],palette.glow);
          } else shard(data,x,.94+bob,z,size*.30,size*(armored?.64:.37),palette.glow,-time);
          shard(data,7.5+side*size*.125,1.53+bob,z+.54,.044,.046,[1,.91,.66],.8);
        }
        const bar=1.06*Math.max(0,run.enemy.hp/run.enemy.max);
        quad(data,[6.97,2.03,z+.25],[8.03,2.03,z+.25],[8.03,2.12,z+.25],[6.97,2.12,z+.25],[.34,.14,.15]);
        quad(data,[6.97,2.03,z+.26],[6.97+bar,2.03,z+.26],[6.97+bar,2.12,z+.26],[6.97,2.12,z+.26],[1,.3,.26]);
        if (hit && p<.59) shard(data,7.5,.99,12.0-p*4,.12,.3,effects[hit.move],time*8);
      } else if (run?.mode!=='route') {
        const color=doorColors[run?.mode] || palette.crystal;
        shard(data,7.5,1.06+bob,9.5,.35,.55,color,time*.8);
        shard(data,7.5,.24,9.5,.60,.24,palette.stone,.78);
      }
      if (guide) shard(data,guide.x,.15+bob,guide.z,.10,.12,palette.crystal,time*2);
      if (data.length) {
        gl.bindBuffer(gl.ARRAY_BUFFER,props);
        gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(data),gl.DYNAMIC_DRAW);
        draw(props,data.length/8);
      }
    }
  };
}
