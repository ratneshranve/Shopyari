import React, { useLayoutEffect, useState, useEffect } from 'react';
import { useNavigate } from '../../../lib/router';
import { FiArrowLeft, FiFileText } from 'react-icons/fi';
import { configService } from '../../../services/configService';

const TermsAndConditions = () => {
  const navigate = useNavigate();
  const [termsText, setTermsText] = useState('Loading Terms & Conditions...');

  useEffect(() => {
    const fetchSettings = async () => {
      try {
        const res = await configService.getSettings();
        if (res.success && res.settings?.termsAndConditions) {
          setTermsText(res.settings.termsAndConditions);
        } else {
          setTermsText('Terms and Conditions details will be available soon.');
        }
      } catch (error) {
        console.error('Failed to fetch terms settings:', error);
        setTermsText('Terms and Conditions details will be available soon.');
      }
    };
    fetchSettings();
  }, []);

  useLayoutEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  return (
    <div className="min-h-screen pb-20" style={{ backgroundColor: 'var(--hs-background)' }}>
      {/* Header */}
      <header className="sticky top-0 z-40 border-b shadow-sm" style={{ backgroundColor: 'var(--hs-background)', borderColor: 'var(--hs-border)' }}>
        <div className="px-4 py-4 flex items-center gap-3">
          <button
            onClick={() => navigate(-1)}
            className="p-2 -ml-2 rounded-full transition-colors"
          >
            <FiArrowLeft className="w-6 h-6" style={{ color: 'var(--hs-text-primary)' }} />
          </button>
          <h1 className="text-xl font-normal" style={{ color: 'var(--hs-text-primary)' }}>Terms & Conditions</h1>
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-4 py-6 space-y-6">
        {/* Dynamic Terms Content */}
        <div className="rounded-3xl p-6 shadow-sm border" style={{ backgroundColor: 'var(--hs-card-bg)', borderColor: 'var(--hs-border)' }}>
          <h3 className="text-sm font-semibold mb-4 uppercase tracking-wider flex items-center gap-2" style={{ color: 'var(--hs-text-primary)' }}>
            <FiFileText className="w-4 h-4 text-[#FF6A00]" /> Policy & Agreement Terms
          </h3>
          <div 
            className="text-sm leading-relaxed" 
            style={{ color: 'var(--hs-text-secondary)' }}
          >
            {termsText.split(/\n{2,}|\r?\n/).filter(p => p.trim()).map((paragraph, i) => (
              <p key={i} className="mb-2">{paragraph}</p>
            ))}
          </div>
        </div>
      </main>
    </div>
  );
};

export default TermsAndConditions;
