// Geometry review renders, independent of a browser. Cotton shading is omitted
// so the silhouette, curvature, book orientation and clearances remain clear.
import * as THREE from 'three';
import sharp from 'sharp';
import { fileURLToPath } from 'node:url';
import { root } from './validate-assistant-model.mjs';

root.getObjectByName('FlameAssistant').position.y = 1.03;
for (const name of ['Left_eye','Right_eye']) root.getObjectByName(name).scale.set(1,1,1);
root.updateMatrixWorld(true);
const width = 800, height = 800;
const key = new THREE.Vector3(-3,5,5).normalize(), fill = new THREE.Vector3(4,2,3).normalize();
for (const [name,eye] of [['front',[0,1.45,7]],['side',[7,1.5,0]],['three-quarter',[4,2.2,7]]]) {
  const camera = new THREE.OrthographicCamera(-1.8,1.8,1.8,-1.8,.01,30);
  camera.position.set(...eye);camera.lookAt(0,1.4,.2);camera.updateMatrixWorld(true);
  const vp = new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
  const pixels = Buffer.alloc(width*height*3);
  for (let i=0;i<width*height;i++) {pixels[i*3]=17;pixels[i*3+1]=28;pixels[i*3+2]=43;}
  const depth = new Float32Array(width*height).fill(Infinity);
  root.traverse(mesh => {
    if (!mesh.isMesh) return;
    const geometry=mesh.geometry,p=geometry.attributes.position,n=geometry.attributes.normal;
    const normalMatrix=new THREE.Matrix3().getNormalMatrix(mesh.matrixWorld);
    const transform=new THREE.Matrix4().multiplyMatrices(vp,mesh.matrixWorld);
    const projected=new Float32Array(p.count*3),colors=new Float32Array(p.count*3);
    const point=new THREE.Vector3(),normal=new THREE.Vector3(),color=new THREE.Color();
    for(let i=0;i<p.count;i++){
      point.fromBufferAttribute(p,i).applyMatrix4(transform);
      projected[i*3]=(point.x*.5+.5)*width;projected[i*3+1]=(.5-point.y*.5)*height;projected[i*3+2]=point.z;
      normal.fromBufferAttribute(n,i).applyMatrix3(normalMatrix).normalize();
      const light=.43+.85*Math.max(0,normal.dot(key))+.22*Math.max(0,normal.dot(fill));
      color.copy(mesh.material.color).multiplyScalar(light).convertLinearToSRGB();
      colors[i*3]=Math.min(255,color.r*255);colors[i*3+1]=Math.min(255,color.g*255);colors[i*3+2]=Math.min(255,color.b*255);
    }
    const ix=geometry.index, count=ix?ix.count:p.count;
    for(let t=0;t<count;t+=3){
      const ia=(ix?ix.getX(t):t)*3,ib=(ix?ix.getX(t+1):t+1)*3,ic=(ix?ix.getX(t+2):t+2)*3;
      const ax=projected[ia],ay=projected[ia+1],bx=projected[ib],by=projected[ib+1],cx=projected[ic],cy=projected[ic+1];
      const denominator=(by-cy)*(ax-cx)+(cx-bx)*(ay-cy);
      if(Math.abs(denominator)<1e-8)continue;
      const minX=Math.max(0,Math.floor(Math.min(ax,bx,cx))),maxX=Math.min(width-1,Math.ceil(Math.max(ax,bx,cx)));
      const minY=Math.max(0,Math.floor(Math.min(ay,by,cy))),maxY=Math.min(height-1,Math.ceil(Math.max(ay,by,cy)));
      for(let y=minY;y<=maxY;y++)for(let x=minX;x<=maxX;x++){
        const u=((by-cy)*(x+.5-cx)+(cx-bx)*(y+.5-cy))/denominator;
        const v=((cy-ay)*(x+.5-cx)+(ax-cx)*(y+.5-cy))/denominator,w=1-u-v;
        if(u<0||v<0||w<0)continue;
        const z=u*projected[ia+2]+v*projected[ib+2]+w*projected[ic+2],pixel=y*width+x;
        if(z>=depth[pixel])continue;
        depth[pixel]=z;
        for(let c=0;c<3;c++)pixels[pixel*3+c]=Math.round(u*colors[ia+c]+v*colors[ib+c]+w*colors[ic+c]);
      }
    }
  });
  const file=fileURLToPath(new URL(`../geometry-${name}.png`, import.meta.url));
  await sharp(pixels,{raw:{width,height,channels:3}}).png().toFile(file);
  console.log(file);
}
