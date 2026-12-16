'use client';

import { Sprout, PackageCheck, ShieldCheck, Headphones } from 'lucide-react';

const promiseCards = [
  {
    icon: Sprout,
    eyebrow: '01',
    title: 'Nursery-Fresh Live Plants',
    description: 'Hand-picked & health-checked straight from our greenhouse before dispatch.',
  },
  {
    icon: PackageCheck,
    eyebrow: '02',
    title: 'Safe, Ventilated Packaging',
    description: 'Recyclable, shock-proof boxes engineered to keep plants thriving in transit.',
  },
  {
    icon: ShieldCheck,
    eyebrow: '03',
    title: '100% Secure Checkout',
    description: 'Protected UPI, Card, NetBanking & COD payments powered by Razorpay.',
  },
  {
    icon: Headphones,
    eyebrow: '04',
    title: 'Lifetime Plant Care Support',
    description: 'Practical care guides & expert assistance whenever your plants need help.',
  },
];

export default function WhyChooseUsSection() {
  return (
    <section className="py-10 sm:py-14">
      <div className="text-center max-w-2xl mx-auto mb-8 sm:mb-10 px-2">
        <p className="text-[11px] sm:text-xs font-montserrat font-semibold uppercase tracking-[0.2em] text-[#2b5a45]">
          The Plant In Garden Promise
        </p>
        <h2 className="mt-2 text-2xl sm:text-3xl font-playfair font-medium text-[#1e3d2f]">
          Quality and care you can always trust
        </h2>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
        {promiseCards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.title}
              className="group relative rounded-2xl border border-[#e2ece4] bg-[#f7faf7] p-5 sm:p-6 transition-all duration-300 hover:-translate-y-0.5 hover:border-[#2b5a45]/40 hover:bg-white hover:shadow-md"
            >
              <div className="flex items-center justify-between mb-4">
                <div className="w-11 h-11 rounded-xl bg-[#1e3d2f] text-white flex items-center justify-center shadow-sm transition-transform duration-300 group-hover:scale-105">
                  <Icon className="w-5 h-5" strokeWidth={1.8} />
                </div>
                <span className="text-xs font-montserrat font-semibold tracking-widest text-[#2b5a45]/45">
                  {card.eyebrow}
                </span>
              </div>

              <h3 className="text-base font-montserrat font-semibold text-[#1e3d2f] leading-snug">
                {card.title}
              </h3>
              <p className="mt-2 text-xs sm:text-sm font-montserrat text-gray-600 leading-relaxed">
                {card.description}
              </p>
            </div>
          );
        })}
      </div>
    </section>
  );
}
