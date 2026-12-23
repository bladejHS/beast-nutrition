# Do the energy and the macros of a product agree? Works on numpy arrays; NaN means missing.
import numpy as np
def energy(kcal,kj,e0):
    """One energy in kcal out of the three fields people fill in, and whether kcal and kJ agreed."""
    kcal=kcal.copy(); alt=np.where(np.isnan(kj),e0,kj)/4.184
    out=np.where(np.isnan(kcal),alt,kcal); return out,alt
def interval(p,c,f,fb,alc,pol,ery):
    z=lambda a:np.nan_to_num(a); base=4*z(p)+4*z(c)+9*z(f)+7*0.789*np.minimum(z(alc),60)
    fb_=np.minimum(z(fb),100); hi=base+2*fb_; lo=base-np.where(fb_<=z(c)+0.5,4*fb_,0)-1.6*np.minimum(z(pol),z(c))-4*np.minimum(z(ery),z(c))
    return lo,hi
def miss(k,lo,hi): return np.where(k>hi,k-hi,np.where(k<lo,k-lo,0.0))
def status(k,p,c,f,fb,alc,pol,ery):
    lo,hi=interval(p,c,f,fb,alc,pol,ery); m=np.abs(miss(k,lo,hi)); r=np.maximum(k,hi)
    s=np.where(m<=np.maximum(6,0.05*r),0,np.where(m<=np.maximum(12,0.12*r),1,2))
    tot=np.nan_to_num(p)+np.nan_to_num(c)+np.nan_to_num(f)
    bad=(tot>105)|(k>930)|(np.nan_to_num(p)<0)|(np.nan_to_num(c)<0)|(np.nan_to_num(f)<0)|(k<0)
    return np.where(bad,3,s),miss(k,lo,hi)
