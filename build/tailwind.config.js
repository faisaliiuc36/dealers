/** Build: see README ("Rebuilding the CSS"). Run from the build/ folder. */
module.exports = {
  content: ['../index.html', '../js/**/*.js'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', '"Hind Siliguri"', 'system-ui', 'sans-serif'],
        bn: ['"Hind Siliguri"', '"Plus Jakarta Sans"', 'system-ui', 'sans-serif']
      },
      colors: {
        brand: {
          50: '#effcf9', 100: '#d3f8f0', 200: '#a8efe1', 300: '#70e0cf', 400: '#3cc9b8',
          500: '#1fae9f', 600: '#148c83', 700: '#14706b', 800: '#155a57', 900: '#174b49'
        },
        ink: {
          50: '#f5f7fb', 100: '#e9edf5', 200: '#d6dcea', 300: '#b0bad0', 400: '#8391ae',
          500: '#62708f', 600: '#4b5875', 700: '#3b4660', 800: '#252e46', 900: '#131b30', 950: '#0a1020'
        }
      },
      boxShadow: {
        card: '0 1px 2px rgba(16,24,40,.04), 0 1px 3px rgba(16,24,40,.06)',
        lift: '0 12px 28px -8px rgba(16,24,40,.18), 0 4px 10px -4px rgba(16,24,40,.08)',
        glow: '0 10px 24px -8px rgba(20,140,131,.55)'
      },
      keyframes: {
        rise: { '0%': { opacity: 0, transform: 'translateY(8px)' }, '100%': { opacity: 1, transform: 'none' } },
        pop: { '0%': { opacity: 0, transform: 'scale(.97) translateY(10px)' }, '100%': { opacity: 1, transform: 'none' } },
        fade: { '0%': { opacity: 0 }, '100%': { opacity: 1 } },
        grow: { '0%': { transform: 'scaleY(0)' }, '100%': { transform: 'scaleY(1)' } }
      },
      animation: { rise: 'rise .35s ease both', pop: 'pop .22s ease both', fade: 'fade .2s ease both', grow: 'grow .6s cubic-bezier(.2,.8,.2,1) both' }
    }
  },
  plugins: []
};
