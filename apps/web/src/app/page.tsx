import Link from 'next/link';
import { Shield, Sparkles, MapPin, MessageSquare, Lock, ChevronRight, Star, CheckCircle2, Hammer, Package } from 'lucide-react';

/**
 * Landing Page — Public marketplace homepage
 * 
 * Showcases: hero, how-it-works, featured categories, trust signals.
 * Accessible to guests. SEO-optimized with SSR.
 */
export default function HomePage() {
  return (
    <main className="min-h-screen">
      {/* ── Navigation ─────────────────────────────────────── */}
      <nav className="sticky top-0 bg-white/80 backdrop-blur-lg border-b border-[#E8E2D9] z-[1100]">
        <div className="container-app flex items-center justify-between h-16">
          <Link href="/" className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-lg bg-[#C85A32] flex items-center justify-center">
              <Hammer className="w-5 h-5 text-white" />
            </div>
            <span className="text-xl font-bold" style={{ fontFamily: 'var(--font-display)' }}>
              Karigar<span className="text-[#C85A32]">Kart</span>
            </span>
          </Link>

          <div className="hidden md:flex items-center gap-6">
            <Link href="/#how-it-works" className="text-sm text-[#6B635B] hover:text-[#1E1B18] transition-colors">
              How It Works
            </Link>
            <Link href="/#categories" className="text-sm text-[#6B635B] hover:text-[#1E1B18] transition-colors">
              Categories
            </Link>
            <Link href="/#trust" className="text-sm text-[#6B635B] hover:text-[#1E1B18] transition-colors">
              Trust & Safety
            </Link>
          </div>

          <div className="flex items-center gap-3">
            <Link href="/login" className="btn btn-outline text-sm">
              Sign In
            </Link>
            <Link href="/login" className="btn btn-primary text-sm">
              Get Started
            </Link>
          </div>
        </div>
      </nav>

      {/* ── Hero Section ───────────────────────────────────── */}
      <section className="relative overflow-hidden py-20 md:py-32">
        <div className="absolute inset-0 bg-gradient-to-br from-[#FDFBF7] via-[#FDF8F2] to-[#F7EAD9] -z-10" />
        <div className="absolute top-20 right-10 w-72 h-72 rounded-full bg-[#C85A32]/5 blur-3xl -z-10" />
        <div className="absolute bottom-10 left-10 w-96 h-96 rounded-full bg-[#E08E45]/5 blur-3xl -z-10" />

        <div className="container-app text-center">
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-[#EDF7ED] text-[#2E7D32] text-sm font-medium mb-6 animate-fade-in">
            <CheckCircle2 className="w-4 h-4" />
            AI-Verified Artisan Marketplace
          </div>

          <h1 className="text-4xl md:text-6xl lg:text-7xl font-bold tracking-tight max-w-4xl mx-auto leading-[1.1] animate-slide-up" style={{ fontFamily: 'var(--font-display)' }}>
            Authentic Handmade,{' '}
            <span className="text-[#C85A32]">Verified by AI,</span>{' '}
            <span className="text-[#2C4A3E]">Secured by Escrow</span>
          </h1>

          <p className="mt-6 text-lg md:text-xl text-[#6B635B] max-w-2xl mx-auto animate-fade-in">
            Commission custom handmade products from verified artisans near you. 
            Every maker is AI-verified through process reels. Every transaction is 
            protected by escrow.
          </p>

          <div className="mt-10 flex flex-col sm:flex-row items-center justify-center gap-4 animate-slide-up">
            <Link
              href="/login"
              className="btn btn-primary text-base px-8 py-3 shadow-lg shadow-[#C85A32]/20 hover:shadow-xl hover:shadow-[#C85A32]/30 transition-all"
            >
              <Sparkles className="w-5 h-5" />
              Start Custom Order
              <ChevronRight className="w-4 h-4" />
            </Link>
            <Link
              href="/login"
              className="btn btn-outline text-base px-8 py-3"
            >
              <Hammer className="w-5 h-5" />
              Join as Maker
            </Link>
          </div>

          {/* Stats */}
          <div className="mt-16 grid grid-cols-3 gap-8 max-w-lg mx-auto animate-fade-in">
            <div>
              <div className="text-2xl md:text-3xl font-bold text-[#C85A32]">500+</div>
              <div className="text-sm text-[#6B635B] mt-1">Verified Makers</div>
            </div>
            <div>
              <div className="text-2xl md:text-3xl font-bold text-[#2C4A3E]">98%</div>
              <div className="text-sm text-[#6B635B] mt-1">Satisfaction Rate</div>
            </div>
            <div>
              <div className="text-2xl md:text-3xl font-bold text-[#E08E45]">48hr</div>
              <div className="text-sm text-[#6B635B] mt-1">Buyer Protection</div>
            </div>
          </div>
        </div>
      </section>

      {/* ── How It Works ───────────────────────────────────── */}
      <section id="how-it-works" className="py-20 bg-white">
        <div className="container-app">
          <div className="text-center mb-16">
            <h2 className="text-3xl md:text-4xl font-bold" style={{ fontFamily: 'var(--font-display)' }}>
              How Karigar<span className="text-[#C85A32]">Kart</span> Works
            </h2>
            <p className="mt-4 text-[#6B635B] max-w-xl mx-auto">
              From discovery to delivery, every step is verified and protected.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
            {[
              {
                icon: <MapPin className="w-6 h-6" />,
                title: "Discover Nearby Makers",
                desc: "Find verified artisans near your location using our geospatial search. Browse their process reels and portfolios.",
                color: "#C85A32",
                step: "01",
              },
              {
                icon: <MessageSquare className="w-6 h-6" />,
                title: "Chat & Get Quotes",
                desc: "Discuss your custom order directly with makers through our secure in-app messaging. Receive transparent quotes.",
                color: "#2C4A3E",
                step: "02",
              },
              {
                icon: <Lock className="w-6 h-6" />,
                title: "Fund Escrow",
                desc: "Pay securely via UPI, cards, or crypto. Funds are held in escrow until you confirm delivery satisfaction.",
                color: "#E08E45",
                step: "03",
              },
              {
                icon: <Package className="w-6 h-6" />,
                title: "48-Hour Protection",
                desc: "After delivery, you have 48 hours to inspect your order. Raise a dispute or let the payout release automatically.",
                color: "#0288D1",
                step: "04",
              },
            ].map((item, i) => (
              <div key={i} className="card group relative overflow-hidden hover:border-transparent transition-all duration-300">
                <div
                  className="absolute top-0 left-0 w-full h-1 transition-all duration-300 group-hover:h-1.5"
                  style={{ backgroundColor: item.color }}
                />
                <div className="flex items-center justify-between">
                  <div
                    className="w-12 h-12 rounded-xl flex items-center justify-center"
                    style={{ backgroundColor: `${item.color}15`, color: item.color }}
                  >
                    {item.icon}
                  </div>
                  <span className="text-3xl font-bold text-[#E8E2D9]" style={{ fontFamily: 'var(--font-display)' }}>
                    {item.step}
                  </span>
                </div>
                <h3 className="text-lg font-semibold mt-2">{item.title}</h3>
                <p className="text-sm text-[#6B635B] leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Categories ─────────────────────────────────────── */}
      <section id="categories" className="py-20">
        <div className="container-app">
          <div className="text-center mb-16">
            <h2 className="text-3xl md:text-4xl font-bold" style={{ fontFamily: 'var(--font-display)' }}>
              Craft <span className="text-[#C85A32]">Categories</span>
            </h2>
            <p className="mt-4 text-[#6B635B] max-w-xl mx-auto">
              Explore handcrafted excellence across traditional and contemporary disciplines.
            </p>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
            {[
              { name: "Pottery", emoji: "🏺" },
              { name: "Woodwork", emoji: "🪵" },
              { name: "Textiles", emoji: "🧵" },
              { name: "Jewelry", emoji: "💍" },
              { name: "Metalwork", emoji: "⚒️" },
              { name: "Leather", emoji: "👜" },
            ].map((cat, i) => (
              <div
                key={i}
                className="card items-center text-center py-8 cursor-pointer group hover:border-[#C85A32]/30 transition-all"
              >
                <span className="text-4xl group-hover:scale-110 transition-transform duration-200">{cat.emoji}</span>
                <span className="text-sm font-medium mt-2 text-[#1E1B18]">{cat.name}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Trust & Safety ──────────────────────────────────── */}
      <section id="trust" className="py-20 bg-[#2C4A3E] text-white">
        <div className="container-app">
          <div className="text-center mb-16">
            <h2 className="text-3xl md:text-4xl font-bold text-white" style={{ fontFamily: 'var(--font-display)' }}>
              Built for <span className="text-[#E08E45]">Trust</span>
            </h2>
            <p className="mt-4 text-white/70 max-w-xl mx-auto">
              Every layer of Karigar Kart is designed to protect both makers and buyers.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {[
              {
                icon: <Sparkles className="w-8 h-8 text-[#E08E45]" />,
                title: "AI-Verified Process Reels",
                desc: "Makers upload 30-60 second process videos. Our Gemini AI analyzes each frame for authenticity, detecting brand logos, serial markings, and maker presence.",
              },
              {
                icon: <Shield className="w-8 h-8 text-[#E08E45]" />,
                title: "Dual-Rail Escrow",
                desc: "Choose UPI/card payments with nodal escrow, or opt into Web3 smart contract escrow on Polygon/Arbitrum. Funds are released only after confirmed delivery.",
              },
              {
                icon: <Lock className="w-8 h-8 text-[#E08E45]" />,
                title: "Anti-Circumvention Chat",
                desc: "Our platform sanitizes messages to prevent off-platform transactions. Phone numbers, emails, and payment IDs are automatically redacted for your safety.",
              },
            ].map((item, i) => (
              <div key={i} className="p-6 rounded-2xl bg-white/5 border border-white/10 backdrop-blur-sm">
                <div className="mb-4">{item.icon}</div>
                <h3 className="text-lg font-semibold text-white mb-2">{item.title}</h3>
                <p className="text-sm text-white/70 leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── CTA Section ────────────────────────────────────── */}
      <section className="py-20">
        <div className="container-app text-center">
          <div className="max-w-2xl mx-auto">
            <h2 className="text-3xl md:text-4xl font-bold" style={{ fontFamily: 'var(--font-display)' }}>
              Ready to discover{' '}
              <span className="text-[#C85A32]">authentic craftsmanship</span>?
            </h2>
            <p className="mt-4 text-[#6B635B] text-lg">
              Join thousands of buyers and makers on India&apos;s most trusted handmade marketplace.
            </p>
            <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-4">
              <Link
                href="/login"
                className="btn btn-primary text-base px-8 py-3 shadow-lg shadow-[#C85A32]/20"
              >
                Get Started — It&apos;s Free
                <ChevronRight className="w-4 h-4" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* ── Footer ─────────────────────────────────────────── */}
      <footer className="border-t border-[#E8E2D9] py-12 bg-white">
        <div className="container-app">
          <div className="flex flex-col md:flex-row items-center justify-between gap-6">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-[#C85A32] flex items-center justify-center">
                <Hammer className="w-4 h-4 text-white" />
              </div>
              <span className="font-bold" style={{ fontFamily: 'var(--font-display)' }}>
                Karigar<span className="text-[#C85A32]">Kart</span>
              </span>
            </div>

            <div className="flex items-center gap-6 text-sm text-[#6B635B]">
              <span>AI-Verified Handmade Marketplace</span>
              <span>•</span>
              <span>© {new Date().getFullYear()} KarigarKart</span>
            </div>

            <div className="flex items-center gap-2">
              <span className="badge badge-verified">
                <Shield className="w-3 h-3" />
                Escrow Protected
              </span>
            </div>
          </div>
        </div>
      </footer>
    </main>
  );
}
