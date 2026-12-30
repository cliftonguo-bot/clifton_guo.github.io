"""Regenerate text embeddings. Run inside this folder's parent with directory containing the tokenizer and text ONNX files as argument."""
import sys,subprocess,json,hashlib
from pathlib import Path
import numpy as np
from tokenizers import Tokenizer
import onnxruntime as rt
src=Path(sys.argv[1])
def verify(name,digest):
    f=src/name
    if hashlib.sha256(f.read_bytes()).hexdigest()!=digest: raise ValueError('Check the version of '+str(f))
    return str(f)
model=rt.InferenceSession(verify('text_model_quantized.onnx','73baab855d406190da9faa498cfedf65f15cf309f4cc7385b7b032e6d08e5c3a'),providers=['CPUExecutionProvider'])
tok=Tokenizer.from_file(verify('tokenizer.json','f7f3b7af117d467b58374797691a6438d3e6b9e9cef800dfd5dced7f697a90cd'))
if not hasattr(tok,'encode'):tok=tok.compile()
menu=json.loads(subprocess.check_output(['node','--input-type=module','-e',"import {menu} from './src/menu.js';console.log(JSON.stringify(menu))"]))
def norm(x):return x/np.linalg.norm(x,axis=-1,keepdims=True)
def encode(sentence):
    ids=tok.encode(sentence).ids
    return norm(model.run(None,{'input_ids':np.array([ids],dtype=np.int64)})[0][0])
features=[]
for row in menu:
    features.append(norm(np.mean([encode(p+row[1]+'.') for p in ['a photo of ', 'a close up photo of ']],axis=0)))
np.asarray(features,dtype='<f4').tofile('vision/meal/labels.f32')
