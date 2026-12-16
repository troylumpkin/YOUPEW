import trimesh,numpy as np,re
def load(path):
    return trimesh.load(path,force='scene')
def chain(s,node):
    par=s.graph.transforms.parents;out=[node]
    while node in par:node=par[node];out.append(node)
    return out[::-1]
def collect(s,rule):
    """rule(chain of node names) -> object key or None. returns {key:[(geom_name,world4x4)]}"""
    O={}
    for n in s.graph.nodes_geometry:
        T,g=s.graph[n];k=rule(chain(s,n))
        if k:O.setdefault(k,[]).append((g,T))
    return O
