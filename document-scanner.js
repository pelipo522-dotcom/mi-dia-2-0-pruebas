/* Mi Día 2.0 · Escáner documental local
 * Captura, ajuste manual de esquinas, corrección de perspectiva y filtros.
 * Todo el procesamiento se realiza en el dispositivo; no carga librerías ni envía imágenes.
 */
(() => {
  "use strict";
  const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
  const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
  function solveLinear(matrix, values){
    const n=values.length, a=matrix.map((row,i)=>[...row,values[i]]);
    for(let col=0;col<n;col++){
      let pivot=col;
      for(let row=col+1;row<n;row++)if(Math.abs(a[row][col])>Math.abs(a[pivot][col]))pivot=row;
      if(Math.abs(a[pivot][col])<1e-10)throw new Error("No se pudo corregir la perspectiva. Ajusta las esquinas.");
      [a[col],a[pivot]]=[a[pivot],a[col]];
      const divisor=a[col][col];
      for(let j=col;j<=n;j++)a[col][j]/=divisor;
      for(let row=0;row<n;row++)if(row!==col){const factor=a[row][col];for(let j=col;j<=n;j++)a[row][j]-=factor*a[col][j]}
    }
    return a.map(row=>row[n]);
  }
  function homography(points,width,height){
    const dest=[[0,0],[width-1,0],[width-1,height-1],[0,height-1]], matrix=[], values=[];
    points.forEach((p,i)=>{const [u,v]=dest[i],x=p.x,y=p.y;matrix.push([u,v,1,0,0,0,-u*x,-v*x]);values.push(x);matrix.push([0,0,0,u,v,1,-u*y,-v*y]);values.push(y)});
    return solveLinear(matrix,values);
  }
  function warp(sourceCanvas,points){
    const top=distance(points[0],points[1]),bottom=distance(points[3],points[2]),left=distance(points[0],points[3]),right=distance(points[1],points[2]);
    const scale=Math.min(1,2200/Math.max(top,bottom),2800/Math.max(left,right));
    const width=Math.max(2,Math.round(Math.max(top,bottom)*scale)),height=Math.max(2,Math.round(Math.max(left,right)*scale));
    if(width*height>6500000)throw new Error("El escaneo es demasiado grande. Prueba con una imagen más pequeña.");
    const src=sourceCanvas.getContext("2d",{willReadFrequently:true}).getImageData(0,0,sourceCanvas.width,sourceCanvas.height),out=document.createElement("canvas");
    out.width=width;out.height=height;
    const target=out.getContext("2d"),dest=target.createImageData(width,height),h=homography(points,width,height),[a,b,c,d,e,f,g,k]=h,sw=sourceCanvas.width,sh=sourceCanvas.height;
    for(let y=0;y<height;y++)for(let x=0;x<width;x++){
      const den=g*x+k*y+1,sx=(a*x+b*y+c)/den,sy=(d*x+e*y+f)/den,index=(y*width+x)*4;
      if(sx<0||sy<0||sx>sw-1||sy>sh-1){dest.data[index+3]=255;continue}
      const x0=Math.floor(sx),y0=Math.floor(sy),x1=Math.min(sw-1,x0+1),y1=Math.min(sh-1,y0+1),fx=sx-x0,fy=sy-y0;
      for(let ch=0;ch<3;ch++){
        const p00=src.data[(y0*sw+x0)*4+ch],p10=src.data[(y0*sw+x1)*4+ch],p01=src.data[(y1*sw+x0)*4+ch],p11=src.data[(y1*sw+x1)*4+ch];
        dest.data[index+ch]=(p00*(1-fx)+p10*fx)*(1-fy)+(p01*(1-fx)+p11*fx)*fy;
      }
      dest.data[index+3]=255;
    }
    target.putImageData(dest,0,0);return out;
  }
  function applyFilter(canvas,mode){
    if(mode==="original")return;
    const ctx=canvas.getContext("2d",{willReadFrequently:true}),frame=ctx.getImageData(0,0,canvas.width,canvas.height),data=frame.data;
    for(let i=0;i<data.length;i+=4){
      if(mode==="bw"){const gray=.299*data[i]+.587*data[i+1]+.114*data[i+2];const value=clamp((gray-128)*1.32+128,0,255);data[i]=data[i+1]=data[i+2]=value}
      else {for(let c=0;c<3;c++)data[i+c]=clamp((data[i+c]-118)*1.16+128+5,0,255)}
    }
    ctx.putImageData(frame,0,0);
  }
  async function toFile(canvas,name){
    const blob=await new Promise((resolve,reject)=>canvas.toBlob(value=>value?resolve(value):reject(new Error("No se pudo preparar la imagen escaneada.")),"image/jpeg",.9));
    const base=String(name||"documento").replace(/\.[^.]+$/,"").slice(0,70)||"documento";
    return new File([blob],base+"-escaneado.jpg",{type:"image/jpeg",lastModified:Date.now()});
  }
  function open(file){
    return new Promise(async(resolve,reject)=>{
      let bitmap=null,decodedImage=null,imageUrl=null,overlay=null,settled=false,points=[],mode="original",drag=-1;
      const finish=value=>{if(settled)return;settled=true;bitmap?.close?.();if(imageUrl)URL.revokeObjectURL(imageUrl);overlay?.remove();resolve(value)};
      try{
        if(!file?.type?.startsWith("image/"))throw new Error("Selecciona una fotografía para escanear.");
        if(file.size>35*1024*1024)throw new Error("La fotografía supera el límite de 35 MB.");
        let imageWidth,imageHeight,imageSource;
        if(typeof createImageBitmap==="function"){
          try{bitmap=await createImageBitmap(file);imageSource=bitmap;imageWidth=bitmap.width;imageHeight=bitmap.height}catch(error){imageSource=null}
        }
        if(!imageSource){
          if(typeof Image!=="function"||typeof URL?.createObjectURL!=="function")throw new Error("Este navegador no permite procesar la imagen localmente.");
          imageUrl=URL.createObjectURL(file);
          decodedImage=await new Promise((resolveImage,rejectImage)=>{const img=new Image();img.onload=()=>resolveImage(img);img.onerror=()=>rejectImage(new Error("No se pudo abrir la fotografía. Prueba con otra imagen."));img.src=imageUrl;if(img.decode)img.decode().then(()=>resolveImage(img)).catch(()=>{});});
          imageSource=decodedImage;imageWidth=decodedImage.naturalWidth||decodedImage.width;imageHeight=decodedImage.naturalHeight||decodedImage.height;
        }
        if(!imageWidth||!imageHeight)throw new Error("La fotografía no tiene dimensiones válidas.");
        const ratio=Math.min(1,1800/imageWidth,2400/imageHeight),width=Math.max(1,Math.round(imageWidth*ratio)),height=Math.max(1,Math.round(imageHeight*ratio));
        const source=document.createElement("canvas");source.width=width;source.height=height;
        source.getContext("2d").drawImage(imageSource,0,0,width,height);
        points=[{x:width*.04,y:height*.04},{x:width*.96,y:height*.04},{x:width*.96,y:height*.96},{x:width*.04,y:height*.96}];
        overlay=document.createElement("div");overlay.className="md-scan-overlay";overlay.id="documentScanner";
        overlay.innerHTML='<section class="md-scan-panel" role="dialog" aria-modal="true" aria-labelledby="mdScanTitle"><header class="md-scan-header"><div><b id="mdScanTitle">Escanear documento</b><small>Ajusta las cuatro esquinas al borde del papel</small></div><button type="button" class="icon-btn" data-scan-cancel aria-label="Cerrar escáner">×</button></header><div class="md-scan-preview"><canvas id="mdScanCanvas"></canvas><svg id="mdScanSvg" aria-label="Esquinas ajustables"><polygon id="mdScanPolygon"></polygon><g id="mdScanHandles"></g></svg></div><p class="md-scan-tip">Arrastra los círculos de las esquinas. Intenta incluir solo el documento y evita sombras fuertes.</p><div class="md-scan-filters"><button type="button" class="btn secondary active" data-scan-filter="original">Color</button><button type="button" class="btn secondary" data-scan-filter="bw">Blanco y negro</button><button type="button" class="btn secondary" data-scan-filter="enhance">Mejorar contraste</button></div><div class="md-scan-actions"><button type="button" class="btn secondary" data-scan-reset>Restablecer esquinas</button><button type="button" class="btn primary" data-scan-save>Corregir y guardar</button></div><small class="md-scan-status" aria-live="polite">Procesamiento privado en este dispositivo.</small></section>';
        document.body.appendChild(overlay);
        const canvas=overlay.querySelector("#mdScanCanvas"),svg=overlay.querySelector("#mdScanSvg"),polygon=overlay.querySelector("#mdScanPolygon"),handles=overlay.querySelector("#mdScanHandles"),status=overlay.querySelector(".md-scan-status");
        canvas.width=width;canvas.height=height;canvas.getContext("2d").drawImage(source,0,0);
        svg.setAttribute("viewBox","0 0 "+width+" "+height");svg.setAttribute("preserveAspectRatio","none");
        const draw=()=>{polygon.setAttribute("points",points.map(p=>p.x+","+p.y).join(" "));handles.innerHTML=points.map((p,i)=>'<circle data-corner="'+i+'" cx="'+p.x+'" cy="'+p.y+'" r="'+Math.max(14,Math.min(width,height)*.018)+'"></circle>').join("")};
        draw();
        svg.addEventListener("pointerdown",event=>{const target=event.target.closest("[data-corner]");if(!target)return;drag=Number(target.dataset.corner);svg.setPointerCapture?.(event.pointerId);event.preventDefault()});
        svg.addEventListener("pointermove",event=>{if(drag<0)return;const matrix=svg.getScreenCTM();if(!matrix)return;const p=svg.createSVGPoint();p.x=event.clientX;p.y=event.clientY;const local=p.matrixTransform(matrix.inverse());points[drag]={x:clamp(local.x,0,width),y:clamp(local.y,0,height)};draw()});
        const stopDrag=()=>{drag=-1};svg.addEventListener("pointerup",stopDrag);svg.addEventListener("pointercancel",stopDrag);
        overlay.querySelector("[data-scan-cancel]").addEventListener("click",()=>finish(null));
        overlay.addEventListener("keydown",event=>{if(event.key==="Escape")finish(null)});
        overlay.querySelector("[data-scan-reset]").addEventListener("click",()=>{points=[{x:width*.04,y:height*.04},{x:width*.96,y:height*.04},{x:width*.96,y:height*.96},{x:width*.04,y:height*.96}];draw()});
        overlay.querySelectorAll("[data-scan-filter]").forEach(button=>button.addEventListener("click",()=>{mode=button.dataset.scanFilter;overlay.querySelectorAll("[data-scan-filter]").forEach(b=>b.classList.toggle("active",b===button))}));
        overlay.querySelector("[data-scan-save]").addEventListener("click",async event=>{
          const button=event.currentTarget;button.disabled=true;status.textContent="Corrigiendo perspectiva y preparando el escaneo…";
          try{
            const cross=(a,b,c)=>(b.x-a.x)*(c.y-b.y)-(b.y-a.y)*(c.x-b.x);
            const turns=points.map((p,i)=>cross(p,points[(i+1)%4],points[(i+2)%4])),area=Math.abs(points.reduce((sum,p,i)=>sum+p.x*points[(i+1)%4].y-p.y*points[(i+1)%4].x,0))/2;if(points.some((p,i)=>distance(p,points[(i+1)%4])<Math.min(width,height)*.05)||turns.some(v=>Math.abs(v)<1)||!(turns.every(v=>v>0)||turns.every(v=>v<0))||area<width*height*.01)throw new Error("Las esquinas deben formar un cuadrilátero válido, sin cruzarse y con una superficie suficiente.");
            const output=warp(source,points);applyFilter(output,mode);const result=await toFile(output,file.name);finish(result);
          }catch(error){status.textContent=error.message||"No se pudo procesar el documento.";button.disabled=false}
        });
        overlay.querySelector("[data-scan-cancel]").focus();
      }catch(error){bitmap?.close?.();reject(error)}
    });
  }
  window.MiDiaScanner={open};
})();
