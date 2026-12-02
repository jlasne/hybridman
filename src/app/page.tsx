import Nav from "@/components/Nav";
import Hero from "@/components/Hero";
import RaceTicker from "@/components/RaceTicker";
import WaitlistSection from "@/components/WaitlistSection";
import Coaching from "@/components/Coaching";
import Footer from "@/components/Footer";

// Re-render daily so the race ticker drops finished races
export const revalidate = 86400;

export default function Home() {
  return (
    <>
      <Nav />
      <main id="top">
        <Hero />
        <RaceTicker />
        <WaitlistSection />
        <Coaching />
      </main>
      <Footer />
    </>
  );
}
