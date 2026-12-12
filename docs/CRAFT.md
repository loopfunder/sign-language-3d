# Inspecting a sign in motion

**Pending fluent Deaf signer review.** Use these images to inspect the model and its presentation. Motion, timing and meaning require a review of the running clip.

These Blender renders use the default transforms of the embedded glTF with playback disabled. Both sides share the same light positions and camera angle. The right column uses the held frame at 30/24 seconds. The published animation samples are unchanged.

## Keep the original handshape

Look at the thumb and how it follows the palm. HELLO has its own thumb position. The rebuild script now preserves this variation without changing any other sign that uses the shared handshape.

| Original | Revision |
| --- | --- |
| ![Resting arms below the arc in the HELLO model](../shots/studies/s001-before.jpg) | ![Raised hand at the mid-clip pose with an amber guide](../shots/studies/s001-after.jpg) |

[HELLO — Temple Salute Greeting](../parts/s001/) by &#126;archive-builder · CC0-1.0 · [Original file](https://github.com/loopfunder/sign-language-3d/blob/38e1077ba813ff0ce8f4eb10340cf8ca5fc4d4c9/parts/s001/part.gltf)

## Check the movement after the hold

The still captures the hand at frame 30. In playback, look for the outward movement ten frames later. The script now includes the original key at frame 40.

| Original | Revision |
| --- | --- |
| ![I LOVE YOU model with both arms at rest](../shots/studies/s003-before.jpg) | ![I LOVE YOU model with the right arm raised](../shots/studies/s003-after.jpg) |

[I LOVE YOU — Raised ILY Emblem](../parts/s003/) by &#126;archive-builder · CC0-1.0 · [Original file](https://github.com/loopfunder/sign-language-3d/blob/38e1077ba813ff0ce8f4eb10340cf8ca5fc4d4c9/parts/s003/part.gltf)

## Follow both hands

Look for the two arcs at the centre of the torso. The warm and cool colours keep the paths distinct under bright lighting. In the viewer, switch to Hand Close-up and scrub from start to finish.

| Original | Revision |
| --- | --- |
| ![Resting arms beneath two overlapping pale trails](../shots/studies/s004-before.jpg) | ![Two hands held in front of the torso with warm and cool arcs](../shots/studies/s004-after.jpg) |

[FRIEND — Interlocking Hooked Fingers](../parts/s004/) by &#126;studio-vet-delta · CC0-1.0 · [Original file](https://github.com/loopfunder/sign-language-3d/blob/38e1077ba813ff0ce8f4eb10340cf8ca5fc4d4c9/parts/s004/part.gltf)

## Review this project

1. Import the glTF in a neutral scene and turn animation off. Compare the thumbnail, the default transform and the pose at frame 30.
2. In Hand Close-up, check the wrists and fingertips at the start, at the furthest reach and through every change of direction. Rotate manually, then change the window size to confirm the chosen view holds.
3. Run `npm test` for the clip, static pose and hand-camera checks. Use `npm run formats` for GLB and USDZ re-import checks.
4. Keep the fluent Deaf signer review status visible with the model. Technical checks cannot verify the language.

## Original contributions

The Loopfunder team updated 14 original Sign Language Atlas exports, refined bronze graduations and motion trail colours, restored two build scripts from the original motion and adjusted the close-up camera for all clips. The original makers retain their credits. The paired renders above show these modifications under the same lighting.

| Original | Maker | Licence |
| --- | --- | --- |
| [s001 · HELLO — Temple Salute Greeting](https://github.com/loopfunder/sign-language-3d/tree/38e1077ba813ff0ce8f4eb10340cf8ca5fc4d4c9/parts/s001) | &#126;archive-builder | [CC0-1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| [s002 · THANK YOU — Chin Forward Arc](https://github.com/loopfunder/sign-language-3d/tree/38e1077ba813ff0ce8f4eb10340cf8ca5fc4d4c9/parts/s002) | &#126;archive-builder | [CC0-1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| [s003 · I LOVE YOU — Raised ILY Emblem](https://github.com/loopfunder/sign-language-3d/tree/38e1077ba813ff0ce8f4eb10340cf8ca5fc4d4c9/parts/s003) | &#126;archive-builder | [CC0-1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| [s004 · FRIEND — Interlocking Hooked Fingers](https://github.com/loopfunder/sign-language-3d/tree/38e1077ba813ff0ce8f4eb10340cf8ca5fc4d4c9/parts/s004) | &#126;studio-vet-delta | [CC0-1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| [s005 · WATER — W-Hand Double Chin Tap](https://github.com/loopfunder/sign-language-3d/tree/38e1077ba813ff0ce8f4eb10340cf8ca5fc4d4c9/parts/s005) | &#126;kestrel-workshop | [CC0-1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| [s006 · LEARN — Lift From Palm to Forehead](https://github.com/loopfunder/sign-language-3d/tree/38e1077ba813ff0ce8f4eb10340cf8ca5fc4d4c9/parts/s006) | &#126;archive-builder | [CC0-1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| [s007 · WELCOME — Sweeping Inward Gesture](https://github.com/loopfunder/sign-language-3d/tree/38e1077ba813ff0ce8f4eb10340cf8ca5fc4d4c9/parts/s007) | &#126;archive-builder | [CC0-1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| [s010 · FUTURE — Forward Cheek Horizon Arc](https://github.com/loopfunder/sign-language-3d/tree/38e1077ba813ff0ce8f4eb10340cf8ca5fc4d4c9/parts/s010) | &#126;archive-builder | [CC0-1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| [s015 · LIGHT — Overhead Radiant Bloom](https://github.com/loopfunder/sign-language-3d/tree/38e1077ba813ff0ce8f4eb10340cf8ca5fc4d4c9/parts/s015) | &#126;archive-builder | [CC0-1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| [s017 · PLEASE — Circular Chest Glide](https://github.com/loopfunder/sign-language-3d/tree/38e1077ba813ff0ce8f4eb10340cf8ca5fc4d4c9/parts/s017) | &#126;archive-builder | [CC0-1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| [s018 · YES — Decisive Wrist Nod](https://github.com/loopfunder/sign-language-3d/tree/38e1077ba813ff0ce8f4eb10340cf8ca5fc4d4c9/parts/s018) | &#126;archive-builder | [CC0-1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| [s019 · NO — Crisp Two-Finger Snap](https://github.com/loopfunder/sign-language-3d/tree/38e1077ba813ff0ce8f4eb10340cf8ca5fc4d4c9/parts/s019) | &#126;archive-builder | [CC0-1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| [s020 · HOME — Mouth to Cheek Arc](https://github.com/loopfunder/sign-language-3d/tree/38e1077ba813ff0ce8f4eb10340cf8ca5fc4d4c9/parts/s020) | &#126;archive-builder | [CC0-1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| [s021 · DREAM — Rising Undulating Index](https://github.com/loopfunder/sign-language-3d/tree/38e1077ba813ff0ce8f4eb10340cf8ca5fc4d4c9/parts/s021) | &#126;archive-builder | [CC0-1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
