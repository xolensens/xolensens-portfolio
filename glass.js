// Flat, two-pass renderer. Coordinates are CSS pixels from the top left.
function makeGlass(canvas, cards) {
  const gl=canvas.getContext('webgl',{alpha:false,antialias:false,depth:false})
  if (!gl) return null
  const head='precision highp float;\n'
  function program(vert,frag) {
    const p=gl.createProgram()
    for(const [kind,src] of [[gl.VERTEX_SHADER,vert],[gl.FRAGMENT_SHADER,frag]]){
      const s=gl.createShader(kind)
      gl.shaderSource(s,head+src)
      gl.compileShader(s)
      if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s))
      gl.attachShader(p,s)
    }
    gl.bindAttribLocation(p,0,'point')
    gl.linkProgram(p)
    if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p))
    const uniforms={}
    for(let i=0;i<gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);i++){
      const n=gl.getActiveUniform(p,i).name
      uniforms[n]=gl.getUniformLocation(p,n)
    }
    return {p,...uniforms}
  }
  const card=program(`
    attribute vec2 point;
    uniform vec2 res;
    uniform vec4 rect;
    uniform vec2 curve;
    varying vec2 uv;
    void main(){
      uv=point;
      float x=rect.x+point.x*rect.z;
      float lift=curve.x*smoothstep(.30,.45,abs(x/res.x-.5)*curve.y);
      float y=rect.y+point.y*rect.w-lift*(1.-point.y);
      gl_Position=vec4(vec2(x,y)/res*vec2(2.,-2.)+vec2(-1.,1.),0.,1.);
    }`,`
    varying vec2 uv;
    uniform sampler2D poster;
    uniform vec2 size;
    uniform vec4 crop;
    uniform vec3 state;
    void main(){
      float r=size.x*.048;
      vec2 q=abs(uv-.5)*size-size*.5+r;
      float d=length(max(q,0.))+min(max(q.x,q.y),0.)-r;
      float a=1.-smoothstep(-.8,.8,d);
      vec2 cells=vec2(5.,7.), cell=floor(uv*cells);
      float threshold=.04+.92*fract(sin(dot(cell+state.y,vec2(127.1,311.7)))*43758.54);
      vec3 rgb=texture2D(poster,crop.xy+uv*crop.zw).rgb;
      if(state.x<threshold)rgb=vec3(.059,.063,.067);
      else if(state.x<1. && state.x-threshold<.12)
        rgb=mix(rgb,.8*texture2D(poster,crop.xy+(cell+.5)/cells*crop.zw).rgb,.85);
      gl_FragColor=vec4(rgb*state.z,a);
    }`)
  const glass=program(`
    attribute vec2 point;
    varying vec2 uv;
    void main(){uv=point;gl_Position=vec4(point*2.-1.,0.,1.);}`,`
    varying vec2 uv;
    uniform vec2 res;
    uniform float T;
    uniform float bend;
    uniform sampler2D scene;
    float sdf(vec2 p,float r){
      vec2 q=abs(p-res*.5)-res*.5+r;
      return length(max(q,0.))+min(max(q.x,q.y),0.)-r;
    }
    // Advect two scales of noise upward. A second field curls the flame tips.
    float hash(vec2 p){
      vec3 p3=fract(p.xyx*vec3(.1031,.1030,.0973));
      p3+=dot(p3,p3.yzx+33.33);
      return fract((p3.x+p3.y)*p3.z);
    }
    float noise(vec2 p){
      vec2 i=floor(p),f=fract(p);
      f=f*f*(3.-2.*f);
      return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),
                 mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);
    }
    vec3 flames(vec2 st){
      float narrow=1.-smoothstep(.65,1.15,res.x/res.y);
      float side=min(st.x,1.-st.x);
      float y=st.y;
      float edge=1.-smoothstep(0.,.40,side);
      float height=.062+.26*edge*edge+.115*exp(-side*40.);
      height*=1.-.33*narrow;
      float h=y/height;
      if(h>1.65)return vec3(0.);
      float x=st.x*res.x/min(res.x,res.y);
      float t=T*.83;
      vec2 p=vec2(18.*x,y*7.7-t*1.52);
      float flow=noise(p*.79+vec2(6.7,t*.36))-.5;
      float w=noise(p*vec2(1.7,1.06)+vec2(2.2*flow,-t*.83))-.5;
      p.x+=h*(flow*2.95+w*1.3)+.15*sin(3.*t+st.x*15.);
      p.y+=flow*.62;
      float body=noise(p)+.49*noise(p*2.21-vec2(0.,t*.38))+.2*noise(p*4.86+vec2(w,-t));
      float heat=body*.74+.28*flow+.13*w-h*.87-.18;
      float filaments=noise(p*vec2(6.7,2.4)-vec2(0.,t));
      heat+=.10*(filaments-.5);
      float tongues=smoothstep(-.045,.055,heat);
      float spine=smoothstep(.04,.31,heat);
      float core=smoothstep(.25,.68,heat);
      vec3 fire=vec3(.48,.088,.003)*tongues+vec3(.51,.24,.012)*spine+vec3(.32,.43,.105)*core;
      fire+=vec3(.25,.054,.003)*exp(-5.4*abs(heat));
      fire+=vec3(.18,.034,.002)*exp(-h*2.5);
      fire*=mix(.45,1.,smoothstep(.02,.85,edge))*(1.-smoothstep(1.,1.63,h));
      // Hot, short streaks drifting clear of the fire.
      vec2 dust=vec2(x*52.+flow*1.65,y*19.-T*2.15);
      vec2 id=floor(dust),q=fract(dust)-.5;
      float seed=hash(id);
      q.x+=q.y*(seed-.5)*.8;
      float ember=1.-smoothstep(.018,.075,length(q*vec2(1.,.51)));
      fire+=vec3(1.,.36,.055)*ember*step(.86,seed)*smoothstep(.2,.52,h)*(1.-smoothstep(.55,1.6,h));
      return fire;
    }
    void main(){
      vec2 px=uv*res;
      float m=min(res.x,res.y), r=.22*m;
      float rim=.17*m*(1.+.3*(1.-smoothstep(0.,.25,uv.y)));
      float t=clamp(1.+sdf(px,r)/rim,0.,1.)*bend;
      vec2 sampleUV=uv;
      if(t>.001){
        vec2 e=vec2(1.,0.);
        vec2 n=normalize(vec2(sdf(px+e.xy,r)-sdf(px-e.xy,r),sdf(px+e.yx,r)-sdf(px-e.yx,r)));
        sampleUV-=n*t*t*rim*.46/res;
      }
      vec4 card=texture2D(scene,sampleUV);
      vec3 base=vec3(.06,.063,.067);
      if(uv.y<.72&&card.a<1.)base+=flames(uv);
      float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))));
      gl_FragColor=vec4(card.rgb+(1.-card.a)*base+.012*(grain-.5),1.);
    }`)
  function buffer(n){
    const arr=[]
    for(let i=0;i<=n;i++)arr.push(i/n,0,i/n,1)
    const b=gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER,b)
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(arr),gl.STATIC_DRAW)
    return b
  }
  const strip=buffer(48), quad=buffer(1)
  gl.enableVertexAttribArray(0)
  function bind(p,b,w,h){
    gl.useProgram(p.p)
    gl.uniform2f(p.res,w,h)
    gl.bindBuffer(gl.ARRAY_BUFFER,b)
    gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0)
  }
  function texture(){
    const t=gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D,t)
    for(const param of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,param,gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR)
    return t
  }
  const images=cards.map(el=>{
    const t=texture()
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,el.querySelector('img'))
    return t
  })
  const fb=gl.createFramebuffer(), layer=texture()
  gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA)
  return (rects,w,h,time,grid,dirty)=>{
    const ratio=Math.min(devicePixelRatio,2,Math.sqrt(3000000/(w*h)),gl.getParameter(gl.MAX_TEXTURE_SIZE)/Math.max(w,h))
    const W=Math.round(w*ratio),H=Math.round(h*ratio)
    if(canvas.width!==W||canvas.height!==H){
      canvas.width=W;canvas.height=H
      gl.viewport(0,0,W,H)
      gl.bindTexture(gl.TEXTURE_2D,layer)
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,W,H,0,gl.RGBA,gl.UNSIGNED_BYTE,null)
      gl.bindFramebuffer(gl.FRAMEBUFFER,fb)
      gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,layer,0)
      if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Framebuffer')
      dirty=true
    }
    if(dirty){
      gl.bindFramebuffer(gl.FRAMEBUFFER,fb)
      gl.clearColor(0,0,0,0)
      gl.clear(gl.COLOR_BUFFER_BIT)
      gl.enable(gl.BLEND)
      bind(card,strip,w,h)
      rects.forEach(({x,y,width,height,curve,factor,reveal,light,crop},i)=>{
        if(x+width<0||x>w)return
        gl.bindTexture(gl.TEXTURE_2D,images[i])
        gl.uniform4f(card.rect,x,y,width,height)
        gl.uniform2f(card.size,width,height)
        gl.uniform2f(card.curve,curve,factor)
        gl.uniform4fv(card.crop,crop)
        gl.uniform3f(card.state,reveal,i+1,light)
        gl.drawArrays(gl.TRIANGLE_STRIP,0,98)
      })
      gl.disable(gl.BLEND)
      gl.bindFramebuffer(gl.FRAMEBUFFER,null)
    }
    bind(glass,quad,w,h)
    gl.bindTexture(gl.TEXTURE_2D,layer)
    gl.uniform1f(glass.T,time)
    gl.uniform1f(glass.bend,1.-grid)
    gl.drawArrays(gl.TRIANGLE_STRIP,0,4)
  }
}
