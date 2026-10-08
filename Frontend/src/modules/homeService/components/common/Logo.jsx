import React, { forwardRef } from 'react';

import { brandLogo as __hsBrandLogo, brandName as __hsBrandName, onBrandLogoError } from '../../lib/brand';

/**
 * Doormeets Logo Component
 * Uses /cleaning-expert-logo.png from public/ folder
 * Usage: <Logo className="h-12 w-auto" />
 */
const Logo = forwardRef(({ className = "h-12 w-auto", iconOnly = false, ...props }, ref) => {
  return (
    <img
      ref={ref}
      src={__hsBrandLogo()}
      alt={`${__hsBrandName()}`}
      className={className}
      onError={onBrandLogoError}
      {...props}
    />
  );
});

Logo.displayName = 'Logo';

export default Logo;
