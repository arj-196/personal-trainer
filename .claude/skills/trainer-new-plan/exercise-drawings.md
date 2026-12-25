# Drawing an exercise

For an exercise with no fitting catalog image. Start from [example-drawing.svg](example-drawing.svg) and keep its style.

1. **Plan the pose.** Pick the working position and the side view that shows it best. Write down the joint coordinates (head, shoulder, elbow, hand, hip, knee, ankle) before drawing. Keep limb lengths consistent: the upper arm is about 110 units, the torso 170, the thigh 140, the shin 140.
2. **Draw** on the `0 0 800 600` canvas, far limbs first, then torso, near limbs, equipment in front, head.
   - Allowed: `g`, `path`, `rect`, `circle`, `ellipse`, `line`, `polyline`, `polygon` with presentation attributes. No text, `style`, gradients, or links.
   - Colours: background `#f5f0e6`, floor `#e6dfce`, shirt `#ff6b3d`, near leg `#345a78`, far leg `#27435a`, near skin `#d9a07a`, far skin `#c98f68`, equipment `#2f2e2d` and `#4b4a48`.
3. **Look at it.** Render the SVG to PNG with Playwright and view it. Fix wrong joint angles, floating hands or feet, and equipment that doesn't touch the body. Never save a drawing you have not looked at.
4. **Save** it with `save_exercise_drawing`, using the exact exercise name from the plan.
5. **Show** the athlete the PNG (or `preview_url`, which needs the app login). Call `approve_exercise_image` only on their explicit OK; otherwise redraw and save again.
