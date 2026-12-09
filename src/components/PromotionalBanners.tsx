import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Check, ChevronLeft, ChevronRight, Copy } from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { SafeImage } from './ui/SafeImage';
import type { Coupon } from '../types';

interface PromoOffer {
  id: string;
  kicker: string;
  title: string;
  description: string;
  couponCode: string;
  savingsSummary: string;
  ctaLabel: string;
  targetCity?: string;
  targetPath: string;
  image: string;
  imageAlt: string;
}

const DEFAULT_OFFERS: PromoOffer[] = [
  {
    id: 'offer-welcome',
    kicker: 'Featured Offer · First Order',
    title: '20% off curated Indian thalis & signature mains',
    description:
      'Discover top-rated neighborhood kitchens with transparent prep times and live courier tracking. Valid on orders above ₹300.',
    couponCode: 'WELCOME20',
    savingsSummary: 'Up to ₹150 off · Min order ₹300',
    ctaLabel: 'Explore Indian Menus',
    targetPath: '/restaurants?cuisine=Indian',
    image: '/src/assets/images/promo_welcome_feast_1796729910195.jpg',
    imageAlt: 'Plated Indian thali with naan, fragrant biryani, and raita on travertine stone',
  },
  {
    id: 'offer-nagpur',
    kicker: 'Regional Spotlight · Nagpur Kitchens',
    title: 'Save ₹100 on Nagpur Saoji & family feasts',
    description:
      'Order authentic Nagpur Saoji curries, handcrafted thalis, and crisp South Indian platters delivered hot to your doorstep.',
    couponCode: 'FLAT100',
    savingsSummary: 'Flat ₹100 off · Min order ₹500',
    ctaLabel: 'Browse Nagpur Kitchens',
    targetCity: 'Nagpur',
    targetPath: '/restaurants?city=Nagpur',
    image: '/src/assets/images/promo_nagpur_specials_1796729910948.jpg',
    imageAlt: 'Slow-cooked Indian curry in a matte black ceramic handi beside flaky flatbread',
  },
  {
    id: 'offer-bistro',
    kicker: 'Evening Collection · Bistro & Ramen',
    title: '15% off wood-fired sourdough & handmade bowls',
    description:
      'Pair artisanal sourdough pizzas with slow-simmered ramen and patisserie desserts across our partner bistros.',
    couponCode: 'FOODIE15',
    savingsSummary: 'Up to ₹120 off · Min order ₹400',
    ctaLabel: 'Discover All Kitchens',
    targetPath: '/restaurants',
    image: '/src/assets/images/promo_weekend_bistro_1796729911292.jpg',
    imageAlt: 'Wood-fired sourdough flatbread, handmade ramen, and pasta bowls on limestone',
  },
];

export function PromotionalBanners() {
  const { setSelectedCity } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [activeIndex, setActiveIndex] = useState(0);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [liveCoupons, setLiveCoupons] = useState<Record<string, Coupon>>({});

  useEffect(() => {
    let mounted = true;
    api
      .get('/coupons')
      .then((resp) => {
        if (!mounted) return;
        const list: Coupon[] = resp.data?.data?.coupons || [];
        const byCode: Record<string, Coupon> = {};
        for (const c of list) {
          byCode[c.code.toUpperCase()] = c;
        }
        setLiveCoupons(byCode);
      })
      .catch(() => {
        // Keep static curated offer defaults if coupons endpoint is temporarily unreachable
      });
    return () => {
      mounted = false;
    };
  }, []);

  const offers = DEFAULT_OFFERS.map((offer) => {
    const matched = liveCoupons[offer.couponCode.toUpperCase()];
    if (!matched) return offer;
    const discountLabel =
      matched.discountType === 'percent'
        ? `${matched.discountValue}% off`
        : `Flat ₹${matched.discountValue} off`;
    const maxPart = matched.maximumDiscount > 0 ? ` (up to ₹${matched.maximumDiscount})` : '';
    return {
      ...offer,
      savingsSummary: `${discountLabel}${maxPart} · Min order ₹${matched.minimumOrderAmount}`,
    };
  });

  const activeOffer = offers[activeIndex] || offers[0];

  const handlePrev = () => {
    setActiveIndex((prev) => (prev === 0 ? offers.length - 1 : prev - 1));
  };

  const handleNext = () => {
    setActiveIndex((prev) => (prev === offers.length - 1 ? 0 : prev + 1));
  };

  const handleCopyCode = async (code: string) => {
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(code);
      }
      setCopiedCode(code);
      showToast(`Coupon ${code} copied — apply it at checkout`, 'success');
      setTimeout(() => {
        setCopiedCode((curr) => (curr === code ? null : curr));
      }, 2000);
    } catch {
      showToast(`Use code ${code} at checkout`, 'info');
    }
  };

  const handleOfferNavigate = (offer: PromoOffer) => {
    if (offer.targetCity) {
      setSelectedCity(offer.targetCity);
    }
    navigate(offer.targetPath);
  };

  return (
    <section
      aria-label="Promotional Offers"
      className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 border-b border-[#E5E5E5]"
    >
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
        <div>
          <h2 className="font-display text-xl sm:text-2xl font-semibold text-[#252525]">
            Special Offers
          </h2>
          <p className="mt-1 text-sm text-[#777777]">
            Verified dining promotions you can apply directly in your cart at checkout.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className="text-xs text-[#777777] font-mono tabular-nums mr-1">
            0{activeIndex + 1} / 0{offers.length}
          </span>
          <button
            type="button"
            onClick={handlePrev}
            aria-label="Previous promotional offer"
            className="w-9 h-9 inline-flex items-center justify-center rounded-lg border border-[#E5E5E5] bg-white text-[#252525] hover:bg-[#F5F5F5] transition-colors cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleNext}
            aria-label="Next promotional offer"
            className="w-9 h-9 inline-flex items-center justify-center rounded-lg border border-[#E5E5E5] bg-white text-[#252525] hover:bg-[#F5F5F5] transition-colors cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Main Split Promotional Banner */}
      <div className="bg-white border border-[#E5E5E5] rounded-xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
        <div className="lg:col-span-7 bg-[#F5F5F5] aspect-[16/9] lg:aspect-auto lg:min-h-[320px] overflow-hidden">
          <SafeImage
            src={activeOffer.image}
            alt={activeOffer.imageAlt}
            className="w-full h-full object-cover transition-opacity duration-200"
            fallbackLabel={activeOffer.title}
          />
        </div>

        <div className="lg:col-span-5 bg-[#F5F5F5] p-6 sm:p-8 flex flex-col justify-between gap-6 border-t lg:border-t-0 lg:border-l border-[#E5E5E5]">
          <div className="space-y-3">
            <p className="text-xs font-medium text-[#777777]">{activeOffer.kicker}</p>
            <h3 className="font-display text-xl sm:text-2xl font-bold text-[#252525] leading-snug [text-wrap:balance]">
              {activeOffer.title}
            </h3>
            <p className="text-sm text-[#777777] leading-relaxed">{activeOffer.description}</p>
            <p className="text-xs font-medium text-[#252525] tabular-nums pt-1">
              {activeOffer.savingsSummary}
            </p>
          </div>

          <div className="space-y-3 pt-4 border-t border-[#E5E5E5]">
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => void handleCopyCode(activeOffer.couponCode)}
                className="inline-flex items-center gap-2 px-3.5 py-2.5 bg-white border border-[#E5E5E5] hover:border-[#252525] rounded-lg text-xs font-mono font-semibold text-[#252525] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>{activeOffer.couponCode}</span>
                {copiedCode === activeOffer.couponCode ? (
                  <Check className="w-3.5 h-3.5 text-[#252525]" />
                ) : (
                  <Copy className="w-3.5 h-3.5 text-[#777777]" />
                )}
              </button>

              <button
                type="button"
                onClick={() => handleOfferNavigate(activeOffer)}
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#333333] hover:bg-[#111111] text-white text-xs sm:text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>{activeOffer.ctaLabel}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Offer Selector Strip */}
      <div className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
        {offers.map((offer, idx) => {
          const isActive = idx === activeIndex;
          return (
            <button
              key={offer.id}
              type="button"
              onClick={() => setActiveIndex(idx)}
              className={`text-left p-4 rounded-xl border transition-colors cursor-pointer ${
                isActive
                  ? 'bg-[#F5F5F5] border-[#252525]'
                  : 'bg-white border-[#E5E5E5] hover:border-[#777777]'
              }`}
            >
              <div className="flex items-center justify-between gap-2 text-xs text-[#777777]">
                <span className="font-mono font-semibold text-[#252525]">{offer.couponCode}</span>
                <span className="tabular-nums">0{idx + 1}</span>
              </div>
              <p className="mt-1 text-sm font-medium text-[#252525] truncate">{offer.title}</p>
            </button>
          );
        })}
      </div>
    </section>
  );
}
