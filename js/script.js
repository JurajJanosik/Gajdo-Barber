
const API_URL = "http://127.0.0.1:8000";

// MOBILNÉ MENU

const menuButton = document.querySelector('.menu-toggle');
const nav = document.querySelector('.nav');

if (menuButton && nav) {
  menuButton.addEventListener('click', () => {
    const open = nav.classList.toggle('open');

    menuButton.setAttribute('aria-expanded', String(open));
    menuButton.setAttribute('aria-label', open ? 'Zavrieť menu' : 'Otvoriť menu');
  });

  document.querySelectorAll('.nav a').forEach((link) => {
    link.addEventListener('click', () => {
      nav.classList.remove('open');
      menuButton.setAttribute('aria-expanded', 'false');
    });
  });
}

// ANIMÁCIE PRI SCROLLOVANÍ

const observer = new IntersectionObserver((entries, obs) => {
  entries.forEach((entry) => {
    if (entry.isIntersecting) {
      entry.target.classList.add('visible');
      obs.unobserve(entry.target);
    }
  });
}, { threshold: 0.12 });

document.querySelectorAll('.reveal').forEach((element) => {
  observer.observe(element);
});

// BEZPEČNÉ VYPÍSANIE TEXTU

function escapeHTML(value) {
  return String(value ?? '').replace(/[&<>"']/g, (character) => {
    const entities = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#039;'
    };

    return entities[character];
  });
}

// NAČÍTANIE SLUŽIEB Z BACKENDU

async function loadServices() {
  const serviceList = document.querySelector('#serviceList');
  const fineprint = document.querySelector('#servicesFineprint');

  if (!serviceList) return;

  try {
    const response = await fetch(`${API_URL}/api/services/`);

    if (!response.ok) {
      throw new Error('Nepodarilo sa načítať služby.');
    }

    const result = await response.json();

    // Podporuje odpoveď vo forme poľa aj objektu { services: [...] }
    const services = Array.isArray(result)
      ? result
      : result.services ?? [];

    if (services.length === 0) {
      serviceList.innerHTML = `
        <p class="muted">Momentálne nie sú dostupné žiadne služby.</p>
      `;

      if (fineprint) {
        fineprint.style.display = 'none';
      }

      return;
    }

    serviceList.innerHTML = services.map((service, index) => {
      const number = String(index + 1).padStart(2, '0');

      const name = escapeHTML(service.name);
      const description = escapeHTML(service.description);
      const price = Number(service.price);
      const duration = Number(service.duration);

      const formattedPrice = Number.isFinite(price)
        ? price.toLocaleString('sk-SK', {
            maximumFractionDigits: 2
          })
        : '—';

      const durationText = Number.isFinite(duration) && duration > 0
        ? ` · ${duration} min`
        : '';

      return `
        <article class="service reveal">
          <span>${number}</span>
          <div>
            <h3>${name}</h3>
            <p>${description}${durationText}</p>
          </div>
          <b>${formattedPrice} €</b>
          <i>↗</i>
        </article>
      `;
    }).join('');

    // Aktivovanie pôvodných animácií aj pre novo načítané služby
    serviceList.querySelectorAll('.reveal').forEach((element) => {
      observer.observe(element);
    });

    if (fineprint) {
      fineprint.style.display = '';
    }

  } catch (error) {
    console.error('Chyba pri načítaní služieb:', error);

    serviceList.innerHTML = `
      <p class="muted">
        Služby sa momentálne nepodarilo načítať. Skús to prosím neskôr.
      </p>
    `;
  }
}

loadServices();

// PRESMEROVANIE NA SAMOSTATNÚ REZERVAČNÚ STRÁNKU

document.querySelectorAll('a[href="#booking"]').forEach((link) => {
  link.addEventListener('click', (event) => {
    event.preventDefault();
    window.location.href = 'booking.html';
  });
});
