# jamii photography and visual storytelling

## Added assets and placements

All photographs are stored locally under `assets/photos/`; the interface does not hotlink image delivery URLs. The seven JPEG files total approximately 1.78 MiB (1,863,554 bytes). The four project-owner-supplied hero images total 1,030,966 bytes.

| Local file | Photo and photographer | Source | Placement | Current file size |
|---|---|---|---|---:|
| `assets/photos/community-meeting.jpg` | *Community Gathering in Rural African Village*, Şeyhmus Kino | [Pexels photo page](https://www.pexels.com/photo/community-gathering-in-rural-african-village-30616602/) | Photo credits page | 424,204 B |
| `assets/photos/community-conversation.jpg` | *Elderly Men Engaging in Conversation Outdoors*, alvin demule | [Pexels photo page](https://www.pexels.com/photo/elderly-men-engaging-in-conversation-outdoors-37416867/) | Sign-in page | 118,191 B |
| `assets/photos/women-community.jpg` | *Joyful Gathering of Women in Vibrant African Attire*, Sylo Mkaleh | [Pexels photo page](https://www.pexels.com/photo/joyful-gathering-of-women-in-vibrant-african-attire-31775411/) | Landing page role/community section | 290,193 B |
| `assets/photos/ec0bcb8d362aea87dabea00187ea08e3.jpg` | Community gathering photo; photographer not provided | Supplied by the project owner | Landing page hero slideshow | 244,674 B |
| `assets/photos/aea0bfc4a71e3a041551a7cf82afb0d7.jpg` | Outdoor community meeting photo; photographer not provided | Supplied by the project owner | Landing page hero slideshow and group types section | 223,452 B |
| `assets/photos/fdf18fc6bbc4caff1585cf10da2d12da.jpg` | Outdoor group discussion photo; photographer not provided | Supplied by the project owner | Landing page hero slideshow | 414,242 B |
| `assets/photos/1bb722a3db4002647cf80e69034d7939.jpg` | Indoor community meeting photo; photographer not provided | Supplied by the project owner | Landing page hero slideshow | 148,598 B |

## License and use notes

Each source page labels its photograph as free on Pexels. The [Pexels License](https://www.pexels.com/license/) permits free personal and commercial use without requiring attribution. Restrictions include not implying endorsement by people or brands shown and not redistributing the photos as a competing image library. Credits are provided as a courtesy on the public [photo credits page](../photo-credits.html). Confirm the source page and license again before future redistribution or use outside this product.

The images are locally stored JPEGs sized for their current responsive slots. The four new hero photographs were supplied by the project owner; photographer and source details were not included. The hero slideshow starts with its first image at high priority and advances through the four project-owner-supplied community photos on a 6.5 second loop. Visitors can pause or resume it; reduced-motion settings keep the first photo still. Below-fold imagery is lazy-loaded and decoded asynchronously. All image frames reserve layout space. If an image fails, the app hides it and presents a branded, accessible fallback. The responsive layout crops the photos to keep subjects visible, while reduced-motion settings disable the photo hover zoom.

## Replacement with genuine jamii photography

These are editorial stand-ins and do not represent actual users or customer stories. Replace them with original photographs only after obtaining documented permission and informed consent from everyone identifiable, plus confirmation of any location, event, and organizational permissions required for the shoot. Preserve authentic candid context; do not attach claims, testimonials, or group identities that participants have not approved. Update the source/consent record, alt text, credit page, and file-size measurements with each replacement.

Group cards, invitations, group creation, financial records, votes, and settings do not reuse stock photos. User-provided group logos remain the identity shown for each group.

## Skills followed

- `design-taste-frontend`: applied local real-photography direction, no image captions, meaningful alt text, local image placement, photo credit footer link, and responsive visual review.
- `engineering-skills:frontend-design`: maintained the existing product and three-color design system while changing only relevant image-bearing surfaces.
- `brand`: kept photography subordinate to jamii forest/off-white/charcoal colors and its community-first message.
- `design-system`: used the existing tokens, spacing, typography, and responsive conventions.
- `impeccable`: reviewed context and craft floor before edits; preserved a focused visual change and used image fallback states.
- `ui-ux-pro-max`: ran a focused search; applied reserved image dimensions, responsive sizing, reduced motion, and accessible alternative text.
- `engineering-skills:a11y-review`: checked meaningful alt text, responsive readability, error fallback semantics, and reduced-motion behavior.
- `engineering-skills:performance`: checked local image dimensions and byte sizes; used eager/high-priority loading for the hero and lazy/async loading for below-fold photos.
- `engineering-skills:e2e-testing`: used browser-based walkthroughs of landing and sign-in at desktop and mobile sizes and checked photo loading and navigation.
- `engineering-skills:code-review`: reviewed the scoped implementation for alt text, credits, attribution, broken-image behavior, crop/responsive treatment, and unnecessary image usage.
- `imagegen`: not used because this request specifies genuine photography and rejects artificial-looking generated people.

## Performance and accessibility findings

- Added photo payload is approximately 813 KiB across three local files. There is no image conversion utility in the current environment; the JPEGs use Pexels' resized delivery rendition. If the project later adds a conversion step, produce responsive WebP/AVIF variants and recheck visual quality before changing the markup.
- The pre-existing `assets/jamii-logo.png` is approximately 1.2 MB; it was outside this photo-focused scope and was not modified.
- Photo alternatives are descriptive; the sign-in and landing copy remain outside the images; the image wrappers retain set dimensions/aspect ratios, and fallback containers receive an accessible label.
- No new functional interface text below the project's existing 11px legibility floor was introduced. The earlier focused photo search utility returned no results because its Wikimedia fetch failed; Pexels' individual source pages were used instead.
