# Video call backgrounds

Office photos people can put behind themselves in a video call. The catalogue is
`src/modules/video-calls/components/background.ts`. All are from Unsplash, used under the
[Unsplash License](https://unsplash.com/license) (free for commercial use, attribution not required).
Each was downloaded once at 1280×720 from images.unsplash.com and is bundled by Next.js.

| File | Unsplash photo | Unsplash account |
| --- | --- | --- |
| `meeting-room.jpg` | `1497366811353-6870744d04b2` | @sunday_digital |
| `reception.jpg` | `1758448500688-3ababa93fd67` | @aalolens |
| `open-office.jpg` | `1706074793638-da28b90ea8ae` | @hammergroup |
| `lounge.jpg` | `1774953037913-af0cf688491a` | @aalolens |

`public/video-effects/selfie_segmenter.tflite` is Google MediaPipe's selfie segmenter (Apache License 2.0). It finds
the person in the picture. It runs on the person's own device; no video is sent anywhere for this.
