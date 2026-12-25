#!/usr/bin/env python3
"""Bake courses outside Unreal: circuit data, meshes and planting. Usage: bake_track.py lake [cape ...]"""
import argparse,time
import tracks
from export_circuit import export

def main()->None:
    p=argparse.ArgumentParser();p.add_argument('courses',nargs='+',choices=tracks.KEYS);a=p.parse_args()
    for key in a.courses:
        start=time.monotonic();out=tracks.ROOT/f'GeneratedInput/tracks/{key}';out.mkdir(parents=True,exist_ok=True)
        export(tracks.circuit(key),key,tracks.road_kind(tracks.route(key)));tracks.course(key).bake(out);print(f'{key}: baked in {time.monotonic()-start:.0f} s')

if __name__=='__main__':main()
