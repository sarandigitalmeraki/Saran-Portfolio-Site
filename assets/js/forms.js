// Self-contained WebGL 2 renderer. Classic script so a local file preview also works.
(() => {
  'use strict';
  // Closed parametric curves sampled in a periodic moving frame.
  const {sin, cos, PI, sqrt, abs, pow, sign, max, min} = Math;
  const tau = 2 * PI;
  const unit = ([x,y,z]) => {
    const r = 1 / sqrt(x*x+y*y+z*z);
    return [x*r,y*r,z*r];
  };
  const cross = ([x,y,z],[a,b,c]) => [y*c-z*b,z*a-x*c,x*b-y*a];
  const sub = ([x,y,z],[a,b,c]) => [x-a,y-b,z-c];

  function rotate([x,y,z], [a,b,c]) {
    const h = cos(a)*y - sin(a)*z;
    const d = sin(a)*y + cos(a)*z;
    const w = x*cos(b)+d*sin(b);
    return [w*cos(c)-h*sin(c), h*cos(c)+w*sin(c), d*cos(b)-x*sin(b)];
  }

  const forms = [
    {
      path: t => [sin(t)+2*sin(2*t), cos(t)-2*cos(2*t), -1.23*sin(3*t)],
      twist: t => 1.5*t+.42*sin(3*t)+.1,
      shape: [.83, .74, .48],
      angle: [.25, -.22, .48]
    },
    {
      path: t => [2.13*cos(t), 2.13*sin(t), .67*sin(3*t)],
      twist: t => 1.5*t+.1,
      shape: [1.38, .43, .43],
      angle: [-.61, .37, -.34]
    },
    {
      path: t => [2.65*sin(t), 1.38*sin(2*t), 1.03*cos(t)],
      twist: t => t+.5,
      shape: [.9,.8,.72],
      angle: [.2,.1,.58]
    }
  ];

  function* geometry(index, rows=240, cols=88) {
    const {path,twist,shape:[rx,ry,p],angle} = forms[index];
    const pos = new Float32Array((rows+1)*(cols+1)*9);
    const indices = new Uint16Array(rows*cols*6);
    const pts = [], rings = [], slices = 64;
    for(let i=0;i<slices;i++) rings.push(rotate(path(tau*i/slices),angle));
    const exponent = x => sign(x)*pow(abs(x), p);
    const lo = [Infinity,Infinity,Infinity], hi = lo.map(v=>-v);
    for (let i=0;i<=rows;i++) {
      const t = tau*i/rows, o = path(t), a = twist(t);
      const tangent = unit(sub(path(t+.0001),path(t-.0001)));
      const normal = unit(cross(tangent,[0,0,1]));
      const binormal = cross(tangent,normal);
      const ring = [];
      for(let j=0;j<cols;j++){
        const v = tau*j/cols;
        const x = rx*exponent(cos(v)), y = ry*exponent(sin(v));
        const u = x*cos(a)-y*sin(a), w = x*sin(a)+y*cos(a);
        const point = rotate(o.map((c,k)=>c+normal[k]*u+binormal[k]*w),angle);
        for(let k=0;k<3;k++){
          lo[k]=min(lo[k],point[k]); hi[k]=max(hi[k],point[k]);
        }
        ring.push(point);
      }
      pts.push(ring);
      if(i%24===23) yield;
    }
    const center = lo.map((x,i)=>(x+hi[i])/2);
    const scale = 1.69/max(hi[0]-lo[0],hi[1]-lo[1]);
    let stride=0, cursor=0;
    const offset = index===2 ? 0 : cols/2;
    for(let i=0;i<=rows;i++){
      if(i%8===7) yield;
      for(let j=0;j<=cols;j++){
        const k=j%cols;
        const point=pts[i][k];
        const left=i===0 ? pts[rows-1][(k+offset)%cols] : pts[i-1][k];
        const right=i===rows ? pts[1][(k+offset)%cols] : pts[i+1][k];
        const across = sub(pts[i][(k+1)%cols],pts[i][(k+cols-1)%cols]);
        const n=unit(cross(across,sub(right,left)));
        // Ambient occlusion integrated along the curve, independent of camera pose.
        let shade=0;
        for(let s=0;s<slices;s++) {
          const r=rings[s];
          const dx=r[0]-point[0], dy=r[1]-point[1], dz=r[2]-point[2];
          const dot=dx*n[0]+dy*n[1]+dz*n[2];
          if(dot<=0) continue;
          const d2=dx*dx+dy*dy+dz*dz;
          shade+=dot/(d2*d2);
        }
        for(let a=0;a<3;a++) pos[stride++]=(point[a]-center[a])*scale;
        for(let a=0;a<3;a++) pos[stride++]=n[a];
        pos[stride++]=1/(1+shade*(index===0 ? .87 : .42));
        pos[stride++]=i/rows;
        pos[stride++]=j/cols;
        if(i===rows||j===cols)continue;
        const a=i*(cols+1)+j, b=a+cols+1;
        indices[cursor++]=a;indices[cursor++]=a+1;indices[cursor++]=b;
        indices[cursor++]=b;indices[cursor++]=a+1;indices[cursor++]=b+1;
      }
    }
    return {pos,indices};
  }

  const vertexSource = `#version 300 es
  layout(location=0) in vec3 position;
  layout(location=1) in vec3 normal;
  layout(location=2) in vec3 surface;
  uniform mat3 rotation;
  uniform vec2 movement;
  out vec3 N;
  out vec3 material;
  void main(){
    vec3 p=rotation*position;
    gl_Position=vec4(p.xy*movement.x+vec2(0.,movement.y),-p.z*0.75,1.);
    N=rotation*normal;
    material=surface;
  }`;

  const fragmentSource = `#version 300 es
  precision highp float;
  in vec3 N;
  in vec3 material;
  out vec4 color;
  vec3 studio(float nx, float ny, float nz, float ao, float v, float grain){
    float rx=2.0*nz*nx;
    float ry=2.0*nz*ny;
    float rz=2.0*nz*nz-1.0;
    float hair=sin(v*439.823+sin(v*1256.637)*0.32)*0.0015;
    float f=ry+rx*0.42+rz*0.16+hair;
    float key=smoothstep(-0.04,1.06,f)*0.86+0.19*smoothstep(0.8,0.89,f);
    key*=1.0-smoothstep(0.91,1.12,f)*0.84;
    float h=rx+ry*0.32-rz*0.2+hair;
    float rim=smoothstep(0.25,1.0,h)*(1.0-smoothstep(0.9,0.96,h));
    float strip=(1.0-smoothstep(0.012,0.18,abs(h+0.87)+0.06*rz))*0.73;
    float bounce=0.16*smoothstep(0.2,0.95,-f)*(1.0-smoothstep(0.86,1.02,-f));
    float line=(1.0-smoothstep(0.0,0.04,abs(f-0.39)))*0.18*smoothstep(-0.2,1.0,rx);
    float fresnel=pow(1.0-abs(nz),3.0);
    float brightness=(0.035+key+rim+strip+bounce+line+fresnel*0.76)*(0.06+0.94*ao*ao);
    float g=ry-rx*0.54-rz*0.12+hair;
    float hot=(1.0-smoothstep(0.02,0.103,abs(g+0.79)))*smoothstep(-0.6,0.85,rx-rz);
    float glow=smoothstep(0.42,1.1,-g)*smoothstep(-0.42,0.82,rx-rz);
    float orange=(hot+glow*0.45)*(0.5+0.5*ao);
    float footprint=fwidth(v);
    float brushed=sin(v*414.69)*0.018*(1.0-smoothstep(.003,.008,footprint));
    brushed+=sin(v*1382.3)*0.02*(1.0-smoothstep(.001,.0025,footprint));
    float film=grain*(0.032+brightness*0.058)+brushed*brightness;
    float c=brightness*(1.0-min(1.0,orange)*0.84)+film;
    return vec3(c*0.97+orange*1.17,c+orange*0.29,c*1.05+orange*0.036);
  }
  void main(){
    vec3 n=normalize(N);
    float noise=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5;
    color=vec4(studio(n.x,n.y,n.z,material.x,material.z,noise),1.);
  }`;

  function renderer(canvas){
    const gl=canvas.getContext('webgl2',{
      alpha:true,antialias:true,powerPreference:'low-power',failIfMajorPerformanceCaveat:true
    });
    if(!gl) return null;
    const program=gl.createProgram();
    for(const [type,src] of [[gl.VERTEX_SHADER,vertexSource],[gl.FRAGMENT_SHADER,fragmentSource]]){
      const shader=gl.createShader(type);
      gl.shaderSource(shader,src);
      gl.compileShader(shader);
      gl.attachShader(program,shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS)){
      console.warn('Using still sculpture',gl.getProgramInfoLog(program));
      return null;
    }
    gl.useProgram(program);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
    const rotation=gl.getUniformLocation(program,'rotation');
    const movement=gl.getUniformLocation(program,'movement');
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());
    for(let i=0;i<3;i++){
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i,3,gl.FLOAT,false,36,i*12);
    }
    const basis=[[1,0,0],[0,1,0],[0,0,1]];
    let count=0, radius=1;
    return {
      load({pos,indices}){
        count=indices.length;
        radius=0;
        for(let i=0;i<pos.length;i+=9){
          radius=max(radius,pos[i]**2+pos[i+1]**2+pos[i+2]**2);
        }
        radius=sqrt(radius);
        gl.bufferData(gl.ARRAY_BUFFER,pos,gl.STATIC_DRAW);
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,indices,gl.STATIC_DRAW);
      },
      draw(angles,bob,zoom){
        gl.viewport(0,0,canvas.width,canvas.height);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        gl.uniformMatrix3fv(rotation,false,basis.flatMap(axis=>rotate(axis,angles)));
        // The initial pose fills the frame. Pull back slightly during large drags.
        const amount=min(1,(abs(angles[0])+abs(angles[1])+abs(angles[2]))*1.8);
        const scale=1-(1-min(1,.968/radius))*amount;
        gl.uniform2f(movement,scale*zoom,bob);
        gl.drawElements(gl.TRIANGLES,count,gl.UNSIGNED_SHORT,0);
      }
    };
  }

  const $=selector=>document.querySelector(selector);
  const art=$('.art'), canvas=$('canvas'), poster=$('#poster'), object=$('.object');
  const play=$('#play'), hero=$('.hero');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const names=['Knot','Ribbon','Orbit'];
  let gpu=null, index=0, visible=!('IntersectionObserver' in window), paused=reduced.matches, frame=0, prior=0, elapsed=0;
  let pointerX=0,pointerY=0, yaw=0,pitch=0,drag=null,targetX=0,targetY=0;
  let budget=1100, slow=0, revision=0;

  function resize(){
    const side=Math.round(min(budget,art.clientWidth*min(devicePixelRatio,1.7)));
    if(!side || (side===canvas.width && side===canvas.height)) return;
    canvas.width=canvas.height=side;
    if(gpu) paint();
  }

  function paint(){
    const t=elapsed;
    const distance=min(1,max(0,scrollY/innerHeight));
    const motion=reduced.matches && paused ? 0 : distance;
    gpu.draw([pitch+.148*sin(t*.72),yaw+.19*sin(t*.51),.105*sin(t*.44)+.52*motion],
             .018*sin(t*1.14),1-.13*motion);
  }

  function tick(now){
    frame=0;
    const delta=prior?now-prior:16;
    prior=now;
    // Limit fragment work when rendering consistently takes more than two frames.
    if(delta>35 && delta<160) slow++;
    else slow=max(0,slow-1);
    if(slow>18 && canvas.width>560){
      budget=max(540,Math.round(canvas.width*.76));
      slow=0;
      resize();
    }
    const seconds=min(delta,50)*.001;
    elapsed+=seconds;
    const blend=1-Math.exp(-seconds*(drag ? 17 : 5.2));
    yaw+=(targetX+pointerX-yaw)*blend;
    pitch+=(targetY+pointerY-pitch)*blend;
    paint();
    frame=requestAnimationFrame(tick);
  }

  function sync(){
    const run=visible && !document.hidden && !$('dialog').open && !paused;
    play.hidden=false;
    play.classList.toggle('paused',paused);
    play.title=paused?'Play animation':'Pause animation';
    play.setAttribute('aria-label',play.title);
    art.classList.toggle('interactive',!!gpu && !paused);
    poster.style.animationPlayState=run?'running':'paused';
    if(!run || !gpu){
      cancelAnimationFrame(frame);
      prior=frame=0;
    }else if(!frame) frame=requestAnimationFrame(tick);
  }

  // Generate the mesh in small tasks and keep it for subsequent visits.
  const meshes=new Map();
  function prepare(i){
    if(!meshes.has(i)){
      const generator=geometry(i);
      meshes.set(i,new Promise(resolve=>{
        function build(){
          const start=performance.now();
          do{
            const step=generator.next();
            if(step.done){resolve(step.value);return}
          }while(performance.now()-start<4);
          requestAnimationFrame(build);
        }
        requestAnimationFrame(build);
      }));
    }
    return meshes.get(i);
  }

  let loading=false, fallback=false;
  async function start(){
    sync();
    if(gpu || loading || fallback || paused || !visible || document.hidden || $('dialog').open) return;
    loading=true;
    try{
      const requested=index;
      const mesh=await prepare(requested);
      loading=false;
      if(paused || !visible || document.hidden || $('dialog').open) return;
      if(index!==requested) return start();
      gpu=renderer(canvas);
      if(!gpu){fallback=true;return}
      gpu.load(mesh);
      resize();
      paint();
      art.classList.add('live');
    }catch{
      gpu=null;
      fallback=true;
      loading=false;
      art.classList.remove('live');
    }
    sync();
  }

  function updateName(){
    const label=names[index]+', form '+(index+1)+' of '+names.length;
    $('#form-name').textContent=label;
    art.setAttribute('aria-label',label+' — polished metal sculpture');
    $('#current').textContent='0'+(index+1);
    $('.track').style.setProperty('--progress',index*100+'%');
  }

  async function change(direction){
    const id=++revision;
    index=(index+direction+names.length)%names.length;
    updateName();
    const animate=!reduced.matches && !paused;
    const image=new Image();
    image.src='assets/images/form-'+index+'.webp';
    const ready=gpu ? prepare(index) : image.decode().catch(()=>{});
    const exit=animate ? object.animate([
        {opacity:1,transform:'none'},
        {opacity:0,transform:'scale(.84) rotate('+(-14*direction)+'deg)'}
      ],{duration:240,fill:'forwards',easing:'cubic-bezier(.45,0,.9,.5)'}) : null;
    await Promise.all([ready,exit?.finished.catch(()=>{})]);
    if(id!==revision){exit?.cancel();return}
    const next=gpu?await prepare(index):null;
    exit?.cancel();
    if(id!==revision) return;
    elapsed=targetX=targetY=yaw=pitch=0;
    poster.src=image.src;
    if(gpu && next){gpu.load(next);paint()}
    if(animate) object.animate([
      {opacity:0,transform:'scale(.8) rotate('+(14*direction)+'deg)'},
      {opacity:1,transform:'none'}],{duration:760,easing:'cubic-bezier(.15,.75,.16,1)'});
  }

  $('#prev').onclick=()=>change(-1);
  $('#next').onclick=()=>change(1);
  play.onclick=()=>{paused=!paused;start()};
  reduced.addEventListener('change',()=>{paused=reduced.matches;start()});
  art.addEventListener('pointerdown',e=>{
    if(!gpu || paused || !e.isPrimary || e.button!==0) return;
    drag={x:e.clientX,y:e.clientY,yaw:targetX,pitch:targetY};
    art.setPointerCapture(e.pointerId);
  });
  art.addEventListener('lostpointercapture',()=>drag=null);
  hero.addEventListener('pointermove',e=>{
    if(!e.isPrimary || paused || !gpu) return;
    if(drag){
      const speed=4/art.clientWidth;
      targetX=drag.yaw+(e.clientX-drag.x)*speed;
      targetY=drag.pitch+(e.clientY-drag.y)*speed;
    }else if(e.pointerType==='mouse'){
      pointerX=.24*(e.clientX/innerWidth-.5);
      pointerY=.18*(e.clientY/innerHeight-.5);
    }
  },{passive:true});
  hero.addEventListener('pointerleave',()=>{pointerX=pointerY=0});
  canvas.addEventListener('webglcontextlost',e=>{
    e.preventDefault();
    fallback=true;
    gpu=null;
    art.classList.remove('live');
    sync();
  });
  canvas.addEventListener('webglcontextrestored',()=>{fallback=false;start()});
  document.addEventListener('visibilitychange',start);
  new MutationObserver(start).observe($('dialog'),{attributes:true,attributeFilter:['open']});
  if('ResizeObserver' in window) new ResizeObserver(resize).observe(art);
  else window.addEventListener('resize',resize);
  updateName();
  if('IntersectionObserver' in window){
    new IntersectionObserver(([entry])=>{
      visible=entry.isIntersecting;
      start();
    }).observe(art);
  }else start();
})();
