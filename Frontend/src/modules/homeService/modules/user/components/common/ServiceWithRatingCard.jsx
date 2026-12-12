import { brandLogo as __hsFallbackLogo } from "@/modules/homeService/lib/brand";
import React, { memo } from 'react';
import { Link } from '../../../../lib/router';

const ServiceWithRatingCard = memo(({
  image, title, rating, reviews,
  price, originalPrice, discount,
  onClick, onAddClick, compact = false,
  slug
}) => {
  const [imgSrc, setImgSrc] = React.useState(image);

  React.useEffect(() => {
    setImgSrc(image);
  }, [image]);

  const displayPrice = price && !isNaN(price.toString().replace(/[,]/g, ''))
    ? `₹${price}`
    : price || 'Contact for price';

  const cardContent = (
    <div className="w-full h-full flex flex-col border rounded-md p-3 shadow-[0_4px_12px_rgba(0,0,0,0.03)] group-hover:shadow-[0_6px_16px_rgba(0,0,0,0.06)] transition-all duration-300" style={{ backgroundColor: 'var(--hs-card-bg)', borderColor: 'var(--hs-border)' }}>
      {/* Image container */}
      <div className="w-full aspect-[4/3] rounded-[4px] bg-gray-50 overflow-hidden relative mb-3">
        {discount && (
          <div className="absolute top-2 left-2 bg-green-600 text-white text-[9px] font-bold px-1.5 py-0.5 rounded-md z-10">
            {discount.toString().toUpperCase().includes('OFF') ? discount : `${discount}% OFF`}
          </div>
        )}
        {imgSrc ? (
          <img
            src={imgSrc}
            alt={title}
            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
            loading="lazy"
            decoding="async"
            onError={() => setImgSrc(null)}
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center bg-gray-100">
            <img
              src={__hsFallbackLogo()}
              alt="Placeholder"
              className="w-10 h-10 object-contain opacity-40 grayscale"
            />
          </div>
        )}
      </div>

      {/* Info below image */}
      <div className="flex flex-col flex-1 px-0.5 text-left">
        <h3 className="text-[13px] md:text-[15px] font-medium md:font-semibold leading-snug line-clamp-2 min-h-[38px] mb-1" style={{ color: 'var(--hs-text-primary)' }}>
          {title}
        </h3>

        {rating && (
          <div className="flex items-center gap-1 mb-1 text-[10px] sm:text-[11px] md:text-[12px] font-medium whitespace-nowrap overflow-hidden text-ellipsis" style={{ color: 'var(--hs-text-secondary)' }}>
            <span className="text-yellow-500 shrink-0">★</span>
            <span className="font-bold shrink-0" style={{ color: 'var(--hs-text-primary)' }}>{rating}</span>
            {reviews && (
              <span className="truncate" style={{ color: 'var(--hs-text-muted)' }}>
                ({reviews.toString().includes('reviews') ? reviews : `${reviews} reviews`})
              </span>
            )}
          </div>
        )}

        <div className="flex items-baseline gap-2 mt-1 h-5 overflow-hidden">
          <span className={`text-[11.5px] xs:text-[12.5px] md:text-[14px] truncate whitespace-nowrap ${price && !isNaN(price.toString().replace(/[,]/g, '')) ? 'font-semibold' : 'font-normal'}`} style={{ color: 'var(--hs-text-primary)' }}>
            {displayPrice}
          </span>
          {originalPrice && Number(originalPrice) > Number(price) && (
            <span className="text-[10px] md:text-[12px] text-gray-400 line-through shrink-0">
              ₹{originalPrice}
            </span>
          )}
        </div>
      </div>
    </div>
  );

  const containerClasses = "min-w-[130px] w-[130px] xs:min-w-[140px] xs:w-[140px] sm:min-w-[160px] sm:w-[160px] md:min-w-[230px] md:w-[230px] flex shrink-0";

  if (slug && !onClick) {
    return (
      <Link 
        to={`/user/service/${slug}`} 
        className={`${containerClasses} block cursor-pointer transition-all duration-300 hover:-translate-y-1 active:scale-95`}
      >
        {cardContent}
      </Link>
    );
  }

  return (
    <div 
      className={`${containerClasses} cursor-pointer transition-all duration-300 hover:-translate-y-1 active:scale-95`}
      onClick={onClick}
    >
      {cardContent}
    </div>
  );
});

ServiceWithRatingCard.displayName = 'ServiceWithRatingCard';

export default ServiceWithRatingCard;

