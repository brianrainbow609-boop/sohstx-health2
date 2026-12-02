import {TABLE, POCKETS, BALL_RADIUS} from '../hectors-pool-hall/pool.mjs';

const colors=['#fff4da','#efbb31','#347bd6','#e0443d','#8c53b8','#f3852e','#29a16b','#a83f56','#202630'];
const color=n=>colors[n>8?n-8:n];
const rgb=hex=>hex.slice(1).match(/../g).map(c=>parseInt(c,16)/255);
const dot=(a,b)=>a.reduce((sum,v,i)=>sum+v*b[i],0);
const at=(x,y,h=0)=>[x-500,h,y-280];

export function cameraFor(view,width,height) {
  const yaw=view==='end'?1.14:view==='hall'?.13:0;
  const pitch=view==='overhead'?Math.PI/2:view==='end'?.86:.97;
  const s=Math.sin(yaw), c=Math.cos(yaw), p=Math.sin(pitch), q=Math.cos(pitch);
  const right=[c,0,-s], up=[-s*p,q,-c*p], depth=[-s*q,-p,-c*q];
  const scale=Math.min(width/(950*Math.abs(c)+530*Math.abs(s)),height/(p*(950*Math.abs(s)+530*Math.abs(c))+95));
  return {
    right,up,depth,scale,
    project(x,y,h=0) {
      const point=at(x,y,h);
      return [width/2+dot(point,right)*scale,height/2-dot(point,up)*scale];
    },
    pick(x,y,h=0) {
      const lateral=(x-width/2)/scale, forward=((y-height/2)/scale+h*q)/p;
      return {x:500+lateral*c+forward*s,y:280-lateral*s+forward*c};
    }
  };
}

function mesh() {
  const vertices=[];
  const vertex=(p,n,shade)=>vertices.push(...p,...n,...shade);
  return {
    vertices,
    quad(points, normal, shade) {
      for (const i of [0,1,2,0,2,3]) vertex(points[i],normal,shade);
    },
    box(x,y,h,w,d,t,hex) {
      const shade=rgb(hex);
      const [a,b,c,d0]=[at(x,y,h+t),at(x+w,y,h+t),at(x+w,y+d,h+t),at(x,y+d,h+t)];
      const [e,f,g,j]=[at(x,y,h),at(x+w,y,h),at(x+w,y+d,h),at(x,y+d,h)];
      this.quad([a,b,c,d0],[0,1,0],shade);
      this.quad([a,e,f,b],[0,0,-1],shade);
      this.quad([b,f,g,c],[1,0,0],shade);
      this.quad([c,g,j,d0],[0,0,1],shade);
      this.quad([d0,j,e,a],[-1,0,0],shade);
    },
    disk(x,y,h,r,hex,stretch=1) {
      const shade=rgb(hex);
      for (let i=0;i<32;i++) {
        const ring=j=>at(x+r*Math.cos(j*Math.PI/16)*stretch,y+r*Math.sin(j*Math.PI/16),h);
        for (const p of [at(x,y,h),ring(i),ring(i+1)]) vertex(p,[0,1,0],shade);
      }
    },
    ball(b) {
      const shade=rgb(color(b.number)), ivory=rgb('#fff3df');
      for (let i=0;i<12;i++) {
        const tint=b.number>8 && (i<4 || i>=8)?ivory:shade;
        for (let j=0;j<20;j++) {
          for (const [u,v] of [[i,j],[i+1,j],[i+1,j+1],[i,j],[i+1,j+1],[i,j+1]]) {
            const a=u*Math.PI/12, theta=v*Math.PI/10;
            const n=[Math.sin(a)*Math.cos(theta),Math.cos(a),Math.sin(a)*Math.sin(theta)];
            vertex(at(b.x+n[0]*BALL_RADIUS,b.y+n[2]*BALL_RADIUS,(1+n[1])*BALL_RADIUS),n,tint);
          }
        }
      }
    },
    cue(x,y,dx,dy,power) {
      const start=18+power*.15;
      const sections=[[start,start+9,2.5,3,'#6bb6bd'],[start+9,start+108,3,4,'#edca8d'],
        [start+108,start+161,4,5,'#482728'],[start+161,start+168,5,5,'#d6a46b']];
      for (const [a,b,r1,r2,hex] of sections) {
        const shade=rgb(hex);
        for (let i=0;i<12;i++) {
          for (const [j,t,r] of [[i,a,r1],[i,b,r2],[i+1,b,r2],[i,a,r1],[i+1,b,r2],[i+1,a,r1]]) {
            const angle=j*Math.PI/6, side=Math.cos(angle);
            const n=[-dy*side,Math.sin(angle),dx*side];
            vertex(at(x-dx*t+n[0]*r,y-dy*t+n[2]*r,BALL_RADIUS+n[1]*r),n,shade);
          }
        }
      }
    }
  };
}

function furniture() {
  const m=mesh();
  m.box(-800,-800,-113,2600,2160,1,'#202321');
  for (let y=-350;y<900;y+=46) m.box(-280,y,-111,1560,1,1,'#2a2d29');
  m.box(82,72,-39,836,416,33,'#553023');
  m.box(73,63,-9,854,434,6,'#ad7041');
  m.box(82,72,-3,836,416,3,'#24634e');
  for (const x of [119,831]) for (const y of [103,410]) m.box(x,y,-111,50,47,76,'#4e3026');
  for (const y of [66,468]) for (const x of [120,527]) {
    m.box(x,y,-8,353,27,31,'#73412a');
    m.box(x,y===66?93:457,0,353,11,13,'#184b3c');
    for (let d=45;d<350;d+=91) m.disk(x+d,y+13,23.2,3,'#eacc9c',1.3);
  }
  for (const x of [76,897]) {
    m.box(x,110,-8,27,340,31,'#73412a');
    m.box(x===76?103:886,110,0,11,340,13,'#184b3c');
    for (const y of [174,280,386]) m.disk(x+13,y,23.2,3,'#eacc9c',1.3);
  }
  for (const p of POCKETS) {
    m.disk(p.x,p.y,.2,25,'#ad774b');
    m.disk(p.x,p.y,.3,23,'#141917');
    m.disk(p.x,p.y,.4,17,'#080d0e');
  }
  m.disk(620,280,.2,2.7,'#bbd2ab');
  m.disk(250,280,.2,2.7,'#bbd2ab');
  return m.vertices;
}

function webGL(canvas) {
  const gl=canvas.getContext('webgl',{alpha:false,antialias:true,preserveDrawingBuffer:true});
  if (!gl) return null;
  function shader(type, source) {
    const handle=gl.createShader(type);
    gl.shaderSource(handle,source);
    gl.compileShader(handle);
    if (!gl.getShaderParameter(handle,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(handle));
    return handle;
  }
  const program=gl.createProgram();
  gl.attachShader(program,shader(gl.VERTEX_SHADER,`
    attribute vec3 position, normal, tint;
    uniform vec3 right, up;
    uniform mediump vec3 depth;
    uniform vec2 scale;
    varying vec3 n, c, world;
    void main() {
      gl_Position=vec4(dot(position,right)*scale.x,dot(position,up)*scale.y,dot(position,depth)/1800.,1.);
      n=normal; c=tint; world=position;
    }`));
  gl.attachShader(program,shader(gl.FRAGMENT_SHADER,`
    precision mediump float;
    varying vec3 n,c,world;
    uniform mediump vec3 depth;
    void main() {
      vec3 normal=normalize(n);
      vec3 lamp=normalize(vec3(-.36,.87,.34));
      float light=.40+.75*max(0.,dot(normal,lamp));
      vec2 offset=world.xz/656.;
      float glow=exp(-dot(offset,offset));
      float gloss=pow(max(0.,dot(normal,normalize(lamp-depth))),36.);
      gl_FragColor=vec4(c*light*(.56+.44*glow)+vec3(.34,.31,.24)*gloss,1.);
    }`));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  gl.enable(gl.DEPTH_TEST);
  gl.clearColor(.07,.09,.08,1);
  const attributes=['position','normal','tint'].map(name=>gl.getAttribLocation(program,name));
  const uniforms=Object.fromEntries(['right','up','depth','scale'].map(name=>[name,gl.getUniformLocation(program,name)]));
  const staticMesh=furniture(), staticBuffer=gl.createBuffer(), dynamicBuffer=gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER,staticBuffer);
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(staticMesh),gl.STATIC_DRAW);
  function draw(buffer,count) {
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    attributes.forEach((attribute,i)=>{
      gl.enableVertexAttribArray(attribute);
      gl.vertexAttribPointer(attribute,3,gl.FLOAT,false,36,i*12);
    });
    gl.drawArrays(gl.TRIANGLES,0,count/9);
  }
  return (cam,width,height,balls,guide,power,calledPocket)=>{
    gl.viewport(0,0,width,height);
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    for (const name of ['right','up','depth']) gl.uniform3fv(uniforms[name],cam[name]);
    gl.uniform2f(uniforms.scale,2*cam.scale/width,2*cam.scale/height);
    draw(staticBuffer,staticMesh.length);
    const m=mesh();
    if (calledPocket!==null) {
      const p=POCKETS[calledPocket];
      m.disk(p.x,p.y,.5,24,'#f5cc76');
      m.disk(p.x,p.y,.6,20,'#111a17');
    }
    for (const ball of balls) {
      m.disk(ball.x+3,ball.y+3,.8,10,'#174435',1.23);
      m.ball(ball);
    }
    if (guide) m.cue(guide.x,guide.y,guide.dx,guide.dy,power);
    gl.bindBuffer(gl.ARRAY_BUFFER,dynamicBuffer);
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(m.vertices),gl.DYNAMIC_DRAW);
    draw(dynamicBuffer,m.vertices.length);
  };
}

export function trajectory(cue,aim,balls) {
  const dx=Math.cos(aim),dy=Math.sin(aim);
  const edge=(p,d,low,high)=>d>0?(high-p)/d:d<0?(low-p)/d:Infinity;
  let length=Math.min(edge(cue.x,dx,TABLE.left+BALL_RADIUS,TABLE.right-BALL_RADIUS),
    edge(cue.y,dy,TABLE.top+BALL_RADIUS,TABLE.bottom-BALL_RADIUS));
  for (const ball of balls) {
    if (!ball.active || !ball.number) continue;
    const x=ball.x-cue.x,y=ball.y-cue.y;
    const along=x*dx+y*dy,cross=x*dy-y*dx,r=2*BALL_RADIUS;
    if (along>0 && Math.abs(cross)<r) length=Math.min(length,along-Math.sqrt(r*r-cross*cross));
  }
  return {x:cue.x,y:cue.y,dx,dy,length:Math.max(0,length)};
}

export function renderer(canvas, overlay, onFallback) {
  let scene;
  const ctx=overlay.getContext('2d');
  function setup() {
    try { scene=webGL(canvas); } catch { scene=null; }
    canvas.hidden=!scene;
    onFallback(!scene);
  }
  setup();
  canvas.addEventListener('webglcontextlost',event=>{
    event.preventDefault();
    scene=null;
    canvas.hidden=true;
    onFallback(true);
  });
  canvas.addEventListener('webglcontextrestored',setup);
  function draw(view, balls, guide, power, calledPocket) {
    const width=overlay.clientWidth,height=overlay.clientHeight;
    if (!width || !height) return;
    const ratio=Math.min(devicePixelRatio,2);
    for (const layer of [canvas,overlay]) {
      if (layer.width!==Math.round(width*ratio)) layer.width=Math.round(width*ratio);
      if (layer.height!==Math.round(height*ratio)) layer.height=Math.round(height*ratio);
    }
    const cam=cameraFor(scene?view:'overhead',width,height);
    if (scene) scene(cameraFor(view,canvas.width,canvas.height),canvas.width,canvas.height,balls,guide,power,calledPocket);
    ctx.setTransform(ratio,0,0,ratio,0,0);
    ctx.clearRect(0,0,width,height);
    const project=cam.project;
    const circle=(x,y,r,fill)=>{
      ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fillStyle=fill;ctx.fill();
    };
    if (!scene) {
      const rect=(x,y,w,h,fill)=>{
        const p=project(x,y);
        ctx.fillStyle=fill;ctx.fillRect(...p,w*cam.scale,h*cam.scale);
      };
      rect(72,62,856,436,'#87502e');
      rect(104,94,792,372,'#24674d');
      POCKETS.forEach((p,i)=>circle(...project(p.x,p.y),(i===calledPocket?25:23)*cam.scale,i===calledPocket?'#d7a651':'#101918'));
      if (calledPocket!==null) {
        const p=POCKETS[calledPocket];
        circle(...project(p.x,p.y),20*cam.scale,'#101918');
      }
      for (const ball of balls) {
        const p=project(ball.x,ball.y);
        circle(...p,BALL_RADIUS*cam.scale,color(ball.number));
        if (ball.number>8) {
          ctx.save();ctx.clip();
          ctx.fillStyle='#fff3df';
          ctx.fillRect(p[0]-13*cam.scale,p[1]-13*cam.scale,26*cam.scale,7*cam.scale);
          ctx.fillRect(p[0]-13*cam.scale,p[1]+6*cam.scale,26*cam.scale,7*cam.scale);
          ctx.restore();
        }
      }
      if (guide) {
        ctx.beginPath();
        ctx.moveTo(...project(guide.x-guide.dx*18,guide.y-guide.dy*18));
        ctx.lineTo(...project(guide.x-guide.dx*174,guide.y-guide.dy*174));
        ctx.strokeStyle='#eac487';ctx.lineWidth=3;ctx.stroke();
      }
    }
    if (guide) {
      ctx.beginPath();
      ctx.moveTo(...project(guide.x+guide.dx*15,guide.y+guide.dy*15,BALL_RADIUS));
      const end=project(guide.x+guide.dx*guide.length,guide.y+guide.dy*guide.length,BALL_RADIUS);
      ctx.lineTo(...end);
      ctx.setLineDash([4,5]);ctx.lineWidth=1.2;ctx.strokeStyle='#ffebae';ctx.stroke();ctx.setLineDash([]);
      circle(...end,2,'#ffebae');
    }
    for (const ball of balls) if (ball.number) {
      const p=project(ball.x,ball.y,scene?BALL_RADIUS*1.55:0);
      const r=Math.max(2.8,cam.scale*6);
      circle(...p,r,'#fff6e2');
      ctx.fillStyle='#121814';
      ctx.font='700 '+Math.max(5,r*1.48)+'px system-ui';
      ctx.textAlign='center';ctx.textBaseline='middle';
      ctx.fillText(String(ball.number),p[0],p[1]+.3);
    }
  }
  return {
    draw,
    pick(event,view,height) {
      const rect=overlay.getBoundingClientRect();
      return cameraFor(scene?view:'overhead',rect.width,rect.height).pick(event.clientX-rect.left,event.clientY-rect.top,scene?height:0);
    }
  };
}
