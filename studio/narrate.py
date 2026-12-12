"""Generate original English voice tracks. Supply paths to Kokoro's ONNX weights and voices."""
from pathlib import Path
import os,json,hashlib,sys
from kokoro_onnx import Kokoro
import onnxruntime as ort
import numpy as np
import soundfile as sf
lines=Path('studio/lessons.txt').read_text().strip().splitlines()
requested=set(sys.argv[1:])
unknown=requested-{line.split('|',1)[0] for line in lines}
if unknown: raise SystemExit('Unknown lesson: '+', '.join(sorted(unknown)))
folder=Path(os.environ['STUDIO'])
dest=folder/'audio'
dest.mkdir(exist_ok=True)
opt=ort.SessionOptions()
opt.intra_op_num_threads=int(os.getenv("CORES","2"))
opt.inter_op_num_threads=1
opt.add_session_config_entry('session.intra_op.allow_spinning','0')
engine=Kokoro.from_session(ort.InferenceSession(str(folder/'voice/kokoro-v1.0.int8.onnx'),sess_options=opt, providers=['CPUExecutionProvider']),str(folder/'voice/voices-v1.0.bin'))
for idx,line in enumerate(lines):
    key,*parts=line.split('|')
    if requested and key not in requested:continue
    if idx < int(os.getenv('FROM','0')):continue
    assert len(parts)==3
    digest=hashlib.sha256(line.encode()).hexdigest()
    meta=dest/(key+'.json')
    if meta.exists() and json.loads(meta.read_text())['digest']==digest:continue
    timestamps=[0]; samples=[]
    for j,text in enumerate(parts):
        a,sr=engine.create(text,voice='af_heart',speed=1.04,lang='en-us')
        a=a/max(.01,np.max(abs(a)))*.88
        samples.extend([np.zeros(int(.28*sr)),a,np.zeros(int((.58+.41*(j==2))*sr))])
        timestamps.append(sum(map(len,samples))/sr)
    sf.write(dest/(key+'.wav'),np.concatenate(samples),sr)
    meta.write_text(json.dumps(dict(digest=digest,parts=parts,times=timestamps)))
    print(key,round(timestamps[-1],1),flush=True)
