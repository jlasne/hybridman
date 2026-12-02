import SignupForm from "./SignupForm";
import { SPLITS } from "@/lib/links";

export default function SplitsBand({
  title = "Get the newsletter",
  eyebrow = "Free, twice a week",
  text = SPLITS.pitch,
}: {
  title?: string;
  eyebrow?: string;
  text?: string;
}) {
  return (
    <section className="nl" id="splits" aria-labelledby="splits-title">
      <div className="nl__glow early__glow" aria-hidden="true" />
      <div className="nl__row">
        <div>
          <p className="serif accent" data-reveal>{eyebrow}</p>
          <h2 className="big" id="splits-title" data-reveal data-sheen>{title}</h2>
        </div>
        <div className="nl__form" data-reveal>
          <p className="nl__text">{text}</p>
          <SignupForm source="splits" />
        </div>
      </div>
    </section>
  );
}
