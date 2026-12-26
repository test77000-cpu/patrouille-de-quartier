# Convertit les maillages compilés (.npz) de MakeHuman en .obj lisibles par MPFB. Usage : python preparer.py $MAKEHUMAN_DATA
import numpy as np,glob,sys,os
R=sys.argv[1]
for f in sorted(glob.glob(R+'/clothes/*/*.npz')+glob.glob(R+'/hair/*/*.npz')+glob.glob(R+'/eye*/*/*.npz')+glob.glob(R+'/teeth/*/*.npz')+glob.glob(R+'/tongue/*/*.npz')+glob.glob(R+'/proxymeshes/*/*.npz')):
    z=np.load(f,allow_pickle=False); o=f[:-4]+'.obj'
    c=z['coord'];t=z['texco'];fv=z['fvert'];fu=z['fuvs'] if 'fuvs' in z.files else None
    with open(o,'w') as h:
        for v in c:h.write('v %f %f %f\n'%tuple(v))
        for v in t:h.write('vt %f %f\n'%tuple(v[:2]))
        for i in range(len(fv)):
            a=list(fv[i]);b=list(fu[i]) if fu is not None else a
            if len(a)==4 and a[3]==a[0]:a=a[:3];b=b[:3]
            h.write('f '+' '.join('%d/%d'%(x+1,y+1) for x,y in zip(a,b))+'\n')
print('ok')
