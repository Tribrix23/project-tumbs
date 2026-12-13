import * as THREE from 'three';
import { MarchingCubes } from 'three/addons/objects/MarchingCubes.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

export function roundedFlameGeometry(material) {
  // Integrate a continuously tapering curved sweep for each flame. Sparse
  // independent ellipsoids left visible shoulders between their centers.
  // Dense, arc-length-normalized samples approximate a continuous surface.
  const lobes = [{center:[0,-.24,0],radius:[.95,.76,.90],weight:.85}];
  function sweep(points,count,strength) {
    const curve=new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p)),false,'catmullrom',.35);
    const samples=Array.from({length:count},(_,i)=>curve.getPoint(i/(count-1)));
    for(let i=0;i<samples.length;i++){
      const p=samples[i],before=samples[Math.max(0,i-1)],after=samples[Math.min(samples.length-1,i+1)];
      const ds=Math.hypot(after.x-before.x,after.y-before.y)/2;
      const radius=p.z;
      lobes.push({center:[p.x,p.y,0],radius:[radius,radius,radius*.98],weight:strength*ds/radius*Math.sqrt(2/Math.PI)});
    }
  }
  sweep([[0,-.15,.82],[-.08,.25,.58],[-.04,.65,.38],[.03,1.0,.24],[-.05,1.30,.13],[-.09,1.48,.055]],72,.45);
  sweep([[.48,.12,.44],[.60,.45,.27],[.63,.73,.16],[.61,.96,.055]],42,.65);
  const resolution=128, extent=1.7, centerY=.33;
  const volume=new MarchingCubes(resolution,material,false,false,150000);
  volume.isolation=Math.exp(-2);
  // Separability keeps field evaluation fast and analytically smooth.
  const tables=lobes.map(({center,radius,weight})=>({
    weight,
    x:Float64Array.from({length:resolution},(_,i)=>Math.exp(-2*(((i/resolution*2-1)*extent-center[0])/radius[0])**2)),
    y:Float64Array.from({length:resolution},(_,i)=>Math.exp(-2*(((i/resolution*2-1)*extent+centerY-center[1])/radius[1])**2)),
    z:Float64Array.from({length:resolution},(_,i)=>Math.exp(-2*(((i/resolution*2-1)*extent-center[2])/radius[2])**2)),
  }));
  for(let z=0;z<resolution;z++)for(let y=0;y<resolution;y++)for(let x=0;x<resolution;x++){
    let value=0;
    for(const lobe of tables)value+=lobe.weight*lobe.x[x]*lobe.y[y]*lobe.z[z];
    volume.field[z*resolution*resolution+y*resolution+x]=value;
  }
  volume.update();
  const extracted=new THREE.BufferGeometry();
  for(const name of ['position','normal']){
    const source=volume.geometry.attributes[name];
    extracted.setAttribute(name,new THREE.BufferAttribute(source.array.slice(0,volume.count*3),3));
  }
  extracted.scale(extent,extent,extent);extracted.translate(0,centerY,0);
  const result=mergeVertices(extracted,1e-8);
  volume.geometry.dispose();
  return result;
}
