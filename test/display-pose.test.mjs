import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

// Existing 60-frame studies use the held pose at frame 30, 24 frames per second.
// A static consumer only sees a node's default transform, never animation keys.
const specimens = 's001 s002 s003 s004 s005 s006 s007 s010 s012 s013 s014 s015 s017 s018 s019 s020 s021'.split(' ');
for (const id of specimens) {
  test(id + ' holds its mid-sign pose before playback', () => {
    const g=JSON.parse(readFileSync(new URL('../parts/'+id+'/part.gltf',import.meta.url)));
    const buffers=g.buffers.map(b=>Buffer.from(b.uri.split(',')[1],'base64'));
    function floats(index) {
      const a=g.accessors[index], v=g.bufferViews[a.bufferView], values=[];
      assert.equal(a.componentType,5126);
      const size={SCALAR:1,VEC3:3,VEC4:4}[a.type];
      for (let key=0;key<a.count;key++) {
        const start=(v.byteOffset||0)+(a.byteOffset||0)+key*(v.byteStride||size*4);
        values.push(Array.from({length:size},(_,c)=>buffers[v.buffer].readFloatLE(start+c*4)));
      }
      return values;
    }
    const motion=g.animations[0];
    let checked=0;
    for (const channel of motion.channels) {
      const {node,path}=channel.target;
      if (path!=='rotation') continue;
      const sampler=motion.samplers[channel.sampler];
      const times=floats(sampler.input);
      const index=times.findIndex(([time])=>Math.abs(time-30/24)<0.0001);
      assert.ok(index>=0, 'Apex must be sampled');
      const q=floats(sampler.output)[index], fallback=g.nodes[node].rotation ?? [0,0,0,1];
      // q and -q describe the same orientation.
      const error=Math.min(...[1,-1].map(sign=>Math.hypot(...q.map((v,k)=>v-sign*fallback[k]))));
      assert.ok(error<1e-5, g.nodes[node].name+' is at the wrong pose by '+error);
      checked++;
    }
    assert.ok(checked>0);
    assert.equal(g.nodes.filter(node=>node.name==='Pedestal_Bronze_Graduations').length,1);
  });
}

test('the same exported JSON ends with one LF across build hosts', () => {
  const unstable = specimens.filter(id => !/[^\r\n]\n$/.test(
    readFileSync(new URL('../parts/' + id + '/part.gltf', import.meta.url), 'utf8')
  ));
  assert.deepEqual(unstable, []);
});
