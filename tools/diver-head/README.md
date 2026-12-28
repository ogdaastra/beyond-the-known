# The explorer's own head

Makes `assets/models/diver-head.glb`: the head that is seen in windows and, for a moment, in the
glass of the mask. He is made up. No photo and no real person went into him, and none should.

- `shape.py` is who he is: how much of each MakeHuman target he has. Start here to change him.
- `head.py` adds what is only his, and lays the skin out flat, with most of the room for the face.
- `hair.py` lays locks over the skull. `paint.py` paints the skin. `atlas.py` adds eyes and lashes.
- `build.py` runs all of it and writes the file. `src/expedition/own-face.ts` reads it.

The base body and its targets come from MakeHuman, whose assets are
[CC0](https://static.makehumancommunity.org/about/license.html). They are not kept here:

```sh
mkdir -p /tmp/makehuman/npm /tmp/makehuman/pypi && cd /tmp/makehuman
npm pack makehuman-data@0.0.2 && tar xzf makehuman-data-0.0.2.tgz -C npm
pip download makehuman==1.3.2 --no-deps && unzip -q makehuman-1.3.2-*.whl -d pypi
pip install numpy scipy pillow trimesh embreex rtree
python3 tools/diver-head/build.py # from the root of the repository, about a minute
```

Corners carry two things of their own: `_LOOK` (light that gets there, and how wet it is) and
`_LID` (the way to shut eyes).
