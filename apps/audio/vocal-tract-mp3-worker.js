/* Optional MP3 encoder. The encoder is fetched only after the visitor selects MP3 export. */
'use strict';
self.onmessage = event => {
  const {channels,sampleRate,bitrate=192}=event.data||{};
  try {
    importScripts('https://cdn.jsdelivr.net/npm/lamejs@1.2.1/lame.min.js');
    if(!self.lamejs?.Mp3Encoder)throw new Error('The MP3 encoder did not initialize.');
    if(!Array.isArray(channels)||!channels.length)throw new Error('No recorded audio was supplied.');
    const left=new Float32Array(channels[0]);
    const right=channels.length>1?new Float32Array(channels[1]):left;
    const encoder=new self.lamejs.Mp3Encoder(channels.length>1?2:1,sampleRate,bitrate);
    const block=1152,parts=[];
    const toPcm=source=>{const out=new Int16Array(source.length);for(let i=0;i<source.length;i++){const v=Math.max(-1,Math.min(1,source[i]));out[i]=v<0?v*32768:v*32767;}return out;};
    for(let offset=0;offset<left.length;offset+=block){const l=toPcm(left.subarray(offset,Math.min(left.length,offset+block)));const r=channels.length>1?toPcm(right.subarray(offset,Math.min(right.length,offset+block))):l;const encoded=encoder.encodeBuffer(l,r);if(encoded.length)parts.push(encoded);}
    const tail=encoder.flush();if(tail.length)parts.push(tail);
    const length=parts.reduce((sum,part)=>sum+part.length,0),joined=new Uint8Array(length);let cursor=0;for(const part of parts){joined.set(part,cursor);cursor+=part.length;}
    self.postMessage({buffer:joined.buffer},[joined.buffer]);
  } catch(error) { self.postMessage({error:'MP3 encoding failed: '+(error?.message||String(error))}); }
};
