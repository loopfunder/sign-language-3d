# Rebuild Open 3D Sign Language Atlas in Blender

Extract the whole ZIP and work from its top folder. Use Blender 5.3.0 for the examples. Review Python source before running it. The commands use local files and write previews to separate paths. Choose an unused output name if you have run a command before.

The scene script loads tools/rig/signer_rig.py. Keep the rig beside the parts directory in the supplied layout. A local rendering is a visual study and carries no additional language review.

## Build s001

```sh
blender -b --factory-startup --disable-autoexec --offline-mode --threads 2 \
  --python-exit-code 1 -P parts/s001/build.py -- --out s001-preview.gltf
```

The [source inventory](tools/blender-sources.json) lists the shared inputs. Keep the original metadata and the maker credits in CREDITS.txt and catalog.json. Preserve the licence and identify your changes when sharing a modified model.
