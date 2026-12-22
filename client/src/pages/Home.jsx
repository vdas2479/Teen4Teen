import { useState } from "react";
import { Link } from "react-router-dom";
import Decor from "../components/Decor";

// Founders shown on the home page. Photos live in client/public/founders/.
// Each entry is one card; two or more sit side by side on wide screens.
const FOUNDERS = [
  {
    name: "Vedanshi Das",
    role: "Co-founder, CEO/CTO",
    photo: "/founders/vedanshi.jpg",
    photoPosition: "center 50%", // which part of the photo stays in view when cropped to the card
    bio: [
      "Hi! I'm Vedanshi, a junior in high school. I'm the coder behind Teen4Teen: I look after everything technical and help manage the team.",
      "Teen4Teen had a pretty anticlimactic start. Seberina and I were out for boba when she had the idea of a mental health website for underprivileged teenagers around the world.",
      "The principle behind it was simple: mental health support shouldn't be limited to those who can afford it. Everyone deserves a person to talk to, whatever their economic or social circumstances.",
      "Four months later, the website was live. Next, we want to bring Teen4Teen chapters to every school, with workshops on why mental health matters for teenagers."
    ]
  },
  {
    name: "Seberina Lin",
    role: "Co-founder, CEO/CMO",
    photo: "/founders/seberina.jpg",
    photoPosition: "42% 40%", // keeps her face in view when the card is narrow (phones)
    bio: [
      "Hi! I'm Seberina, a high school senior and one of Teen4Teen's co-founders. As CEO and CMO, I lead marketing and logistics, which means I look after our team, our workshops and our podcast.",
      "I wanted to build an organization where teens support teens, and where that support is free and easy for anyone to reach. When I found out Vedanshi had built websites before, I pitched her the idea, so we could create something new together that would help people.",
      "My hope is for Teen4Teen to become a globally recognized organization, so it can reach the people who need it most."
    ]
  }
];

const TILES = [
  { to: "/community", emoji: "💬", title: "Community", desc: "A shared space to ask, listen, and be heard — from people who get it." },
  { to: "/podcast", emoji: "🎧", title: "Podcast", desc: "Short videos on anxiety, grief, identity, and everything in between." },
  { to: "/volunteer", emoji: "🤝", title: "Volunteer Resources", desc: "Give your time. Workshops, opportunities, and how to get started." },
  { to: "/help", emoji: "💌", title: "Help", desc: "Ready to talk to someone? Tell us a little, and we'll find the right person." },
];

const RESOURCES = [
  { name: "Crisis Text Line (US/UK)", url: "https://www.crisistextline.org/" },
  { name: "iCall (India)", url: "https://icallhelpline.org/" },
  { name: "7 Cups", url: "https://www.7cups.com/" },
  { name: "WHO Mental Health Atlas", url: "https://www.who.int/teams/mental-health-and-substance-use/data-research/mental-health-atlas" },
  { name: "Open Counseling", url: "https://www.opencounseling.com/" },
];

// Shows one founder's photo (or their initial if the photo is missing), name, role and bio.
function FounderCard({ founder }) {
  const [photoFailed, setPhotoFailed] = useState(false);
  return (
    <div style={{
      borderRadius: "var(--radius-lg)", overflow: "hidden", background: "white",
      border: "6px solid white", boxShadow: "var(--shadow-soft)"
    }}>
      {photoFailed ? (
        <div aria-hidden="true" style={{
          height: 360, display: "flex", alignItems: "center", justifyContent: "center",
          background: "linear-gradient(135deg, #FBCFE8, #E9D5FF)", color: "var(--purple-deep)",
          fontFamily: "var(--font-display)", fontSize: "6rem"
        }}>
          {founder.name[0]}
        </div>
      ) : (
        <img
          src={founder.photo}
          alt={`${founder.name}, ${founder.role} of Teen4Teen`}
          onError={() => setPhotoFailed(true)}
          style={{ width: "100%", height: 360, objectFit: "cover", objectPosition: founder.photoPosition || "center 25%", display: "block" }}
        />
      )}
      <div style={{ padding: "1.2rem 1.4rem" }}>
        <h3 style={{ fontSize: "1.25rem", margin: 0 }}>{founder.name}</h3>
        <span className="tag" style={{ display: "inline-block", margin: "0.5rem 0 0.8rem" }}>{founder.role}</span>
        {founder.bio.map(text => (
          <p key={text} style={{ margin: "0 0 0.8em", fontSize: "0.92rem" }}>{text}</p>
        ))}
      </div>
    </div>
  );
}

// Renders the public home page.
export default function Home() {
  return (
    <div>
      {/* ── Hero ──────────────────────────────────────────────────── */}
      <div className="page" style={{ paddingTop: "3rem", overflow: "hidden" }}>
        <Decor variant="hero" />
        <div style={{ position: "relative", zIndex: 1, maxWidth: 760 }}>
          <div>
            <span className="chip">🌍 Women supporting women across borders</span>
            <h1 style={{ fontSize: "clamp(2.2rem, 4vw, 3.2rem)", marginTop: "1rem" }}>
              Gentle mental health support for young women who deserve care now.
            </h1>
            <p style={{ fontSize: "1.05rem", maxWidth: 480 }}>
              Teen4Teen connects under-resourced young women and teen girls with
              compassionate volunteer supporters for honest, judgment-free conversations.
            </p>
            <div style={{ display: "flex", gap: "0.9rem", marginTop: "1.5rem", flexWrap: "wrap" }}>
              <Link to="/help" className="btn btn-primary">Request support →</Link>
              <Link to="/community" className="btn btn-secondary">Join the community</Link>
            </div>
          </div>
        </div>
      </div>

      <div className="page" style={{ paddingTop: 0 }}>
        {/* About */}
        <section style={{ marginTop: "1rem", maxWidth: 680 }}>
          <span className="eyebrow">Who we are</span>
          <h2>What Teen4Teen is</h2>
          <p>
            A free space for women and teen girls who have never had an easy way
            to talk to someone about how they're really doing. Maybe therapy was
            never affordable. Maybe it was never available where you live. Maybe
            nobody ever told you it was okay to ask.
          </p>
          <p>
            Here, you can read, watch, post, or request a one-on-one conversation
            with a volunteer who's been trained to listen well — a licensed
            professional donating their time, or a fellow teen trained as a peer
            supporter. There's no pressure to know exactly what you need before
            you show up.
          </p>
          <p style={{ fontSize: "0.9rem" }}>
            Teen4Teen isn't a crisis line or a replacement for emergency care.
            If you're in immediate danger, please use the resources below — we
            want you safe first, always.
          </p>
        </section>

        {/* Quick access tiles */}
        <section style={{ marginTop: "2.8rem" }}>
          <span className="eyebrow">Find your way around</span>
          <h2 style={{ marginBottom: "1.2rem" }}>Where would you like to go?</h2>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "1.1rem" }}>
            {TILES.map(tile => (
              <div key={tile.to} className="card" style={{ display: "flex", flexDirection: "column", gap: "0.6rem" }}>
                <span className="icon-circle">{tile.emoji}</span>
                <h3 style={{ fontSize: "1.15rem", margin: 0 }}>{tile.title}</h3>
                <p style={{ margin: 0, fontSize: "0.92rem", flexGrow: 1 }}>{tile.desc}</p>
                <Link to={tile.to} className="btn btn-secondary" style={{ alignSelf: "flex-start", fontSize: "0.82rem", padding: "0.5em 1.1em" }}>
                  Go there →
                </Link>
              </div>
            ))}
          </div>
        </section>

        {/* About the founders */}
        <section style={{ marginTop: "2.8rem" }}>
          <span className="eyebrow">The people behind it</span>
          <h2 style={{ marginBottom: "1.2rem" }}>About the founders</h2>
          <div style={{
            display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 300px), 1fr))",
            gap: "1.5rem", alignItems: "start", maxWidth: FOUNDERS.length === 1 ? 520 : undefined
          }}>
            {FOUNDERS.map(f => <FounderCard key={f.name} founder={f} />)}
          </div>
        </section>

        {/* Resources panel */}
        <section style={{ marginTop: "2.8rem" }}>
          <span className="eyebrow">Right now</span>
          <h2 style={{ marginBottom: "1.2rem" }}>A few places that can help today</h2>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "0.9rem" }}>
            {RESOURCES.map(r => (
              <a key={r.name} href={r.url} target="_blank" rel="noreferrer" className="card" style={{ textDecoration: "none", fontSize: "0.9rem", fontWeight: 700, color: "var(--ink)" }}>
                {r.name}
              </a>
            ))}
          </div>
        </section>

        {/* Age notice */}
        <section style={{ marginTop: "2.8rem" }}>
          <div className="note-soft">
            This platform is designed for ages 13 and up. If you're under 13,
            please talk to a trusted adult, or visit a{" "}
            <a href="https://kidshelpphone.ca/" target="_blank" rel="noreferrer" style={{ color: "#6B5300", textDecoration: "underline" }}>
              child-appropriate support resource
            </a>.
          </div>
        </section>
      </div>
    </div>
  );
}
