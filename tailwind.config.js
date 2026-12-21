/* Configuración para fabricar css/tailwind.css (los estilos ya hechos).
 * Si se añaden clases nuevas en el HTML o en js/, se vuelve a generar con:
 *   npx tailwindcss@3.4.17 -i css/tailwind.src.css -o css/tailwind.css --minify
 */
module.exports = {
  content: ['./index.html', './views/**/*.html', './js/*.js'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'system-ui', '-apple-system', 'sans-serif'],
        festive: ['"Fredoka"', 'cursive', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'monospace'],
      },
      colors: {
        codegra: {
          50: '#F0F5FC', 100: '#DCE7F7', 200: '#B9CFEE',
          400: '#8ABCE8', 500: '#2554A3', 700: '#163A7A',
          800: '#004A99', 900: '#091A3A',
        },
        cajarural: { 600: '#007A4D', 700: '#005E3B' },
        navidad: { 50: '#FFF1F2', 100: '#FFE0E3', 200: '#FECDD3', 500: '#E11D2E', 600: '#C81E2B', 700: '#A31521' },
        elfo: { 50: '#ECFDF5', 100: '#D1FAE5', 600: '#2E8B57', 700: '#1E6B40' },
        estrella: { 100: '#FEF3C7', 400: '#FBBF24', 500: '#F59E0B', 600: '#D97706' },
        hielo: { 50: '#F7FAFD', 100: '#EBF3FA', 200: '#D7E6F5' }
      },
      boxShadow: {
        'soft': '0 4px 20px -2px rgba(16, 43, 92, 0.08)',
        'card': '0 10px 30px -5px rgba(16, 43, 92, 0.10)',
        'float': '0 18px 40px -8px rgba(16, 43, 92, 0.22)',
        'sticker': '0 5px 0 #8F111B, 0 10px 20px rgba(200, 30, 43, 0.28)',
      }
    }
  }
};
