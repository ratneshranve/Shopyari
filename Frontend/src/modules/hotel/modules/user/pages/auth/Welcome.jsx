import React, { useEffect, useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { useAuthAssets } from '../../hooks/useAuthAssets.js'
import { hasSeenWelcome, markWelcomeSeen } from '@hotelapp/core/auth/welcome.js'

export default function Welcome() {
  const navigate = useNavigate()
  const { assets } = useAuthAssets()
  // Shown once per browser: the first time the app is opened. Seeing it is remembered in the browser's storage, so it comes
  // back only after the cache / site data is cleared. (Read once, so the page does not switch itself off after remembering.)
  const [firstVisit] = useState(() => !hasSeenWelcome())

  useEffect(() => {
    if (firstVisit) markWelcomeSeen()
  }, [firstVisit])

  if (!firstVisit) return <Navigate to="/hotel" replace />

  return (
    <div className="min-h-screen bg-white flex items-center justify-center">
      <div className="w-full max-w-[390px] min-h-screen flex flex-col items-center justify-start pt-11 sm:pt-5 pb-6 px-5 bg-white mx-auto select-none">
        {/* Top Visual Collage Section (Shifted up to top) */}
        <div className="relative w-full flex flex-col items-center pt-1">
          {/* Traveler Hero Cutout Image (Shifted up to top, clean transparent PNG) */}
          <div className="relative z-10 w-[290px] h-[300px] flex items-center justify-center overflow-visible">
            <img
              src={assets.welcomeTravelerImage || '/assets/auth/traveler_hero.png'}
              alt="Luxury Travel Experience"
              className="w-full h-full object-contain pointer-events-none"
            />
          </div>

          {/* Overlapping Triple Photo Cards Collage */}
          <div className="relative -mt-20 w-full flex items-center justify-center z-20 pointer-events-none">
            {/* Card 1: Left Tilted Beach Card */}
            <div className="w-[90px] h-[118px] rounded-2xl overflow-hidden shadow-lg transform -rotate-8 -mr-4 border-2 border-white">
              <img
                src={assets.welcomeCard1 || '/assets/auth/card_beach.jpg'}
                alt="Tropical Beach"
                className="w-full h-full object-cover"
              />
            </div>

            {/* Card 2: Center Elevated Infinity Pool Card */}
            <div className="w-[110px] h-[138px] rounded-2xl overflow-hidden shadow-2xl border-[3.5px] border-white z-10 transform scale-105">
              <img
                src={assets.welcomeCard2 || '/assets/auth/card_pool.jpg'}
                alt="Infinity Pool Sunset"
                className="w-full h-full object-cover"
              />
            </div>

            {/* Card 3: Right Tilted Garden Patio Card */}
            <div className="w-[90px] h-[118px] rounded-2xl overflow-hidden shadow-lg transform rotate-8 -ml-4 border-2 border-white">
              <img
                src={assets.welcomeCard3 || '/assets/auth/card_patio.jpg'}
                alt="Luxury Garden Patio"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </div>

        {/* Bottom Editorial Content & Action */}
        <div className="w-full mt-3.5 text-center flex flex-col items-center">
          {/* Main Headline with Serif Elegance */}
          <h1 className="app-heading">
            Find your{' '}
            <span className="italic font-normal text-[#003B97]">
              dream villa
            </span>
            <br />
            <span className="italic font-normal text-[#003B97]">
              anywhere
            </span>{' '}
            in the world
          </h1>

          {/* Subtitle in Muted Text */}
          <p className="mt-2 text-xs text-[#64748B] leading-relaxed max-w-[280px]">
            {assets.welcomeSubtitle ||
              'Find and book exceptional private villas with a seamless and reliable booking experience.'}
          </p>

          {/* Action Button */}
          <div className="w-full mt-5 max-w-[320px]">
            <button
              type="button"
              onClick={() => navigate('/hotel')}
              className="btn-luxury-primary text-[14.5px] py-3.5 tracking-wide shadow-md"
            >
              Let's Get started
            </button>
          </div>

          {/* Bottom Link to Sign in */}
          <p className="mt-3.5 text-xs text-[#64748B]">
            Already have an account?{' '}
            <Link
              to="/hotel/auth/login"
              className="font-semibold text-[#003B97] hover:text-[#1E5BBF] transition-colors"
            >
              Sign in
            </Link>
          </p>
        </div>
      </div>
    </div>
  )
}
