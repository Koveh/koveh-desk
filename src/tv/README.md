# TV mirroring helpers

`mirror.py` and `fastview.py` come from `~/Github/mirrorcast-macos/cli` (MirrorCast,
PolyForm Noncommercial 1.0.0). Desk runs them with the system `python3`; `src/lib/tv.js`
drives them. Change them there first, then copy them here.

- `mirror.py`: picture and sound to any DLNA TV, about 3 s behind.
- `fastview.py`: Samsung Smart TVs (2011-2015): the TV's own browser shows JPEG frames,
  well under a second behind, no sound.
