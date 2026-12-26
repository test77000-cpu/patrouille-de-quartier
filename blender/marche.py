# Extrait un cycle de marche d'une capture de mouvement .bvh (CMU Graphics Lab Motion Capture Database, mocap.cs.cmu.edu)
# et l'écrit en séries de Fourier dans js/marche.js. Usage : python marche.py 07_12.bvh > ../js/marche.js
import sys,json
import numpy as np
L=open(sys.argv[1]).read().split('\n');nom=[];par=[];off=[];can=[];pile=[];i=0;cur=None
while not L[i].startswith('MOTION'):
    w=L[i].split()
    if w and w[0] in('ROOT','JOINT'):nom.append(w[1]);par.append(pile[-1] if pile else -1);off.append(None);can.append([]);cur=len(nom)-1
    elif w and w[0]=='End':nom.append(nom[cur]+'_fin');par.append(cur);off.append(None);can.append([]);cur=len(nom)-1
    elif w and w[0]=='{':pile.append(cur)
    elif w and w[0]=='}':pile.pop()
    elif w and w[0]=='OFFSET':off[cur]=np.array([float(v) for v in w[1:4]])
    elif w and w[0]=='CHANNELS':can[cur]=w[2:]
    i+=1
dt=float(L[i+2].split()[-1]);D=np.array([[float(v) for v in l.split()] for l in L[i+3:] if l.strip()]);N=len(D)
def rot(ax,a):
    a=np.radians(a);c,s=np.cos(a),np.sin(a);R=np.zeros((len(a),3,3));k='XYZ'.index(ax);R[:,k,k]=1;p,q=[(1,2),(2,0),(0,1)][k];R[:,p,p]=c;R[:,q,q]=c;R[:,p,q]=-s;R[:,q,p]=s;return R
P={};G={};col=0
for j,n in enumerate(nom):
    T=np.tile(off[j],(N,1));R=np.tile(np.eye(3),(N,1,1))
    for c in can[j]:
        if c.endswith('position'):T[:,'XYZ'.index(c[0])]+=D[:,col]
        else:R=R@rot(c[0],D[:,col])
        col+=1
    if par[j]<0:P[n]=T;G[n]=R
    else:
        q=nom[par[j]];P[n]=P[q]+np.einsum('nij,nj->ni',G[q],T);G[n]=G[q]@R
deb=int(.15*N);fin=int(.95*N)          # la première image est souvent une pose de calibrage
d=P['Hips'][fin-1]-P['Hips'][deb];cap=np.arctan2(d[0],d[2]);c,s=np.cos(cap),np.sin(cap);Q=np.array([[c,0,-s],[0,1,0],[s,0,c]])
for n in P:P[n]=P[n][deb:fin]@Q.T
leg=np.linalg.norm(P['LeftUpLeg']-P['LeftLeg'],axis=1).mean()+np.linalg.norm(P['LeftLeg']-P['LeftFoot'],axis=1).mean()
u=lambda a,b:(P[b]-P[a])/np.linalg.norm(P[b]-P[a],axis=1)[:,None]
sag=lambda v:-np.arctan2(v[:,2],-v[:,1]);lat=lambda v:np.arctan2(v[:,0],-v[:,1])
h=u('RightUpLeg','LeftUpLeg');e=u('RightArm','LeftArm');t=u('Hips','Neck' if 'Neck' in P else 'Neck1')
S={'bassinY':-np.arctan2(h[:,2],h[:,0]),'bassinZ':np.arcsin(h[:,1]),'busteX':np.arctan2(t[:,2],t[:,1]),'busteY':-np.arctan2(e[:,2],e[:,0]),'busteZ':np.arcsin(e[:,1])}
for k,m in(('G','Left'),('D','Right')):
    cu=u(m+'UpLeg',m+'Leg');ti=u(m+'Leg',m+'Foot');pi=u(m+'Foot',m+'ToeBase');S['cuisse'+k]=sag(cu);S['cuisseZ'+k]=lat(cu);S['tibia'+k]=sag(ti);S['pied'+k]=np.unwrap(-np.arctan2(pi[:,1],pi[:,2]))
    S['bras'+k]=sag(u(m+'Arm',m+'ForeArm'));S['avant'+k]=sag(u(m+'ForeArm',m+'Hand'))
    v=np.linalg.norm(np.gradient(P[m+'Foot'],axis=0),axis=1)+np.linalg.norm(np.gradient(P[m+'ToeBase'],axis=0),axis=1);S['pied'+k]-=np.median(S['pied'+k][v<np.quantile(v,.2)])   # pied à plat = 0
z=P['LeftFoot'][:,2]-P['Hips'][:,2];pics=[k for k in range(12,len(z)-12) if z[k]==z[k-12:k+13].max() and z[k]>0]
per=np.diff(pics);print('cycles',len(per),'durée',per.mean()*dt,'vitesse/jambe',np.linalg.norm(P['Hips'][-1]-P['Hips'][0])/(len(z)*dt)/leg,file=sys.stderr)
M=64;x=np.arange(M)/M;C={k:np.mean([np.interp(a+x*(b-a),np.arange(len(v)),v) for a,b in zip(pics,pics[1:])],axis=0) for k,v in S.items()}
moit=lambda v:np.roll(v,-M//2);R={}
for k in('bras','avant'):R[k]=(C[k+'G']+moit(C[k+'D']))/2            # gauche et droite rendues identiques, à un demi-cycle
# Jambes : la capture fléchit trop les genoux (allure de cow-boy). On prend les angles usuels d'une marche normale, en degrés,
# selon le pourcentage du cycle depuis la pose du talon : cuisse et pied par rapport à la verticale et au sol, flexion du genou.
def courbe(T):
    q=sorted(T.items());X=np.array([a for a,_ in q],float);Y=np.array([b for _,b in q],float);X=np.r_[X-100,X,X+100];Y=np.r_[Y,Y,Y]
    m=np.zeros(len(X));m[1:-1]=(Y[2:]-Y[:-2])/(X[2:]-X[:-2]);t=x*100;i=np.searchsorted(X,t,side='right')-1;h=X[i+1]-X[i];w=(t-X[i])/h
    return np.radians((2*w**3-3*w**2+1)*Y[i]+(w**3-2*w**2+w)*h*m[i]+(3*w**2-2*w**3)*Y[i+1]+(w**3-w**2)*h*m[i+1])
R['cuisse']=-courbe({0:28,10:24,20:15,30:4,40:-7,50:-16,60:-9,70:8,80:23,90:29})
genou=courbe({0:4,6:11,13:16,20:14,30:8,40:5,50:12,60:35,72:60,80:48,90:18,96:5});R['tibia']=R['cuisse']+genou
R['pied']=courbe({0:-19,8:-2,14:0,33:0,42:5,50:18,57:40,64:60,72:50,80:24,90:-6,96:-18})
for k in('bassinY','bassinZ','busteY','busteZ'):R[k]=(C[k]-moit(C[k]))/2
R['busteX']=(C['busteX']+moit(C['busteX']))/2
# Longueur du cycle : déplacement du pied d'appui par rapport à la hanche, pour qu'il ne glisse pas.
av=.5*np.sin(-R['cuisse'])+.5*np.sin(-R['tibia'])+.09*np.sin(np.maximum(0,R['pied']));foulee=(av[6]-av[30])*M/24
print('// Cycle de marche humain (capture de mouvement CMU, mocap.cs.cmu.edu), produit par blender/marche.py. Ne pas modifier à la main.')
print('// Pour chaque angle (radians, repère du corps) : moyenne, puis cosinus et sinus des harmoniques. Phase 0 : le talon gauche se pose.')
print('export const FOULEE = %.3f; // longueur d\'un cycle, en longueurs de jambe'%foulee)
print('export const CYCLE = {')
for k,v in R.items():
    F=np.fft.rfft(v)/M;H=[round(float(F[0].real),4)]
    for m in range(1,8):H+=[round(2*float(F[m].real),4),round(-2*float(F[m].imag),4)]
    print('  %s: %s,'%(k,json.dumps(H)));print('%8s moy %6.1f min %6.1f max %6.1f'%(k,*np.degrees([v.mean(),v.min(),v.max()])),file=sys.stderr)
print('};')
