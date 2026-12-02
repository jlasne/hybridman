import SignupForm from "./SignupForm";

export default function SplitsBand({
  title = "Get The Splits",
  eyebrow = "Free, twice a week",
  text = "2 short emails a week: a training rule, a race to plan for, and the best of the Journal.",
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
          <SignupForm source="splits" label="Get The Splits" hint="Free. 2 emails a week. Unsubscribe in 1 click." />
        </div>
      </div>
    </section>
  );
}
