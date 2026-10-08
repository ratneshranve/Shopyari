/**
 * Centralized Theme Colors Configuration
 * Separate themes for User and Vendor modules
 * Update colors here to change theme across entire app
 * 
 * Usage:
 * - User module: import { userTheme } from '../../../../theme'
 * - Vendor module: import { vendorTheme } from '../../../../theme'
 * - Worker module: import { workerTheme } from '../../../../theme'
 */

// Doormeets Core Brand Colors
const brand = {
  teal: '#FF6A00', // Primary Red/Rust
  yellow: '#E85D04', // Primary Hover
  orange: '#FF8A3D', // Primary Light / Accent
  gradient: 'linear-gradient(135deg, #FF6A00 0%, #FF8A3D 50%, #E85D04 100%)',
  conic: 'conic-gradient(from 0deg, #FF6A00, #FF8A3D, #E85D04)'
};

// User Theme Colors
const userTheme = {
  backgroundGradient: 'linear-gradient(180deg, #FFFFFF 0%, #F8F9FA 100%)',
  gradient: brand.gradient,
  headerGradient: 'linear-gradient(135deg, #FF6A00 0%, #FF8A3D 50%, #E85D04 100%)',
  headerBg: '#FFFFFF',
  button: brand.teal,
  primary: brand.teal,
  icon: brand.teal,
  cardShadow: '0 8px 16px -2px rgba(255, 106, 0, 0.15), 0 4px 8px -1px rgba(255, 106, 0, 0.1)',
  cardBorder: '1px solid #E5E7EB',
  brand: brand
};

// Vendor Theme Colors
const vendorTheme = {
  backgroundGradient: 'linear-gradient(to bottom, rgba(255, 159, 69, 0.03) 0%, rgba(255, 184, 108, 0.02) 10%, #FFF8F1 20%)',
  gradient: brand.gradient,
  headerGradient: brand.teal,
  button: brand.teal,
  primary: brand.teal,
  icon: brand.teal,
  brand: brand
};

// Worker Theme Colors
const workerTheme = {
  backgroundGradient: 'linear-gradient(to bottom, rgba(255, 159, 69, 0.03) 0%, rgba(255, 184, 108, 0.02) 10%, #FFF8F1 20%)',
  gradient: brand.gradient,
  headerGradient: brand.teal,
  button: brand.teal,
  primary: brand.teal,
  icon: brand.teal,
  brand: brand
};

// Default theme (for backward compatibility)
const themeColors = userTheme;

// Export all themes
export { userTheme, vendorTheme, workerTheme, brand };
export default themeColors;
