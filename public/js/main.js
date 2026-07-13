// =========================================================
// ClinicConnect — client-side behavior
// =========================================================

document.addEventListener('DOMContentLoaded', () => {
  initFlashAutoHide();
  initScrollAnimations();
  initNotifications();
  initStarRatingWidgets();
  initMedicineAutocomplete();
});

// ---------------- Medicine/diagnosis autocomplete by specialization ----------------
const SPECIALTY_SUGGESTIONS = {
  'General Physician': {
    medicines: ['Paracetamol 500mg', 'Amoxicillin 500mg', 'Azithromycin 500mg', 'Cetirizine 10mg', 'Ibuprofen 400mg', 'ORS Sachet', 'Pantoprazole 40mg', 'Metformin 500mg'],
    diagnoses: ['Viral fever', 'Common cold', 'Acid reflux', 'Seasonal allergy', 'Hypertension', 'Type 2 diabetes'],
  },
  Pediatrician: {
    medicines: ['Paracetamol Syrup 125mg/5ml', 'Amoxicillin Syrup', 'ORS Sachet', 'Cetirizine Syrup', 'Vitamin D3 Drops', 'Zinc Sulphate Syrup'],
    diagnoses: ['Viral fever', 'Common cold', 'Ear infection', 'Growth checkup', 'Vaccination visit'],
  },
  Dentist: {
    medicines: ['Amoxicillin 500mg', 'Metronidazole 400mg', 'Ibuprofen 400mg', 'Chlorhexidine Mouthwash', 'Clove Oil'],
    diagnoses: ['Dental caries', 'Gingivitis', 'Tooth sensitivity', 'Wisdom tooth impaction'],
  },
  Cardiologist: {
    medicines: ['Atorvastatin 10mg', 'Aspirin 75mg', 'Metoprolol 25mg', 'Amlodipine 5mg', 'Clopidogrel 75mg'],
    diagnoses: ['Hypertension', 'High cholesterol', 'Angina', 'Arrhythmia follow-up'],
  },
  Dermatologist: {
    medicines: ['Cetirizine 10mg', 'Clobetasol Cream', 'Fusidic Acid Cream', 'Isotretinoin 20mg', 'Calamine Lotion'],
    diagnoses: ['Acne', 'Eczema', 'Fungal infection', 'Contact dermatitis'],
  },
  Orthopedic: {
    medicines: ['Ibuprofen 400mg', 'Diclofenac Gel', 'Calcium + Vitamin D3', 'Tramadol 50mg', 'Thiocolchicoside 4mg'],
    diagnoses: ['Lower back pain', 'Knee osteoarthritis', 'Sprain', 'Fracture follow-up'],
  },
  Gynecologist: {
    medicines: ['Folic Acid 5mg', 'Iron + Folic Acid', 'Mefenamic Acid 500mg', 'Calcium Tablets'],
    diagnoses: ['Antenatal checkup', 'Irregular periods', 'PCOS follow-up', 'Routine gynae checkup'],
  },
  'ENT Specialist': {
    medicines: ['Cetirizine 10mg', 'Azithromycin 500mg', 'Nasal Saline Spray', 'Amoxiclav 625mg'],
    diagnoses: ['Sinusitis', 'Throat infection', 'Ear wax blockage', 'Allergic rhinitis'],
  },
  Ophthalmologist: {
    medicines: ['Moxifloxacin Eye Drops', 'Artificial Tears', 'Ciprofloxacin Eye Drops', 'Prednisolone Eye Drops'],
    diagnoses: ['Conjunctivitis', 'Refractive error', 'Dry eye syndrome', 'Routine eye checkup'],
  },
  Psychiatrist: {
    medicines: ['Sertraline 50mg', 'Escitalopram 10mg', 'Alprazolam 0.25mg', 'Propranolol 40mg'],
    diagnoses: ['Generalized anxiety', 'Mild depression', 'Insomnia', 'Follow-up review'],
  },
};

function initMedicineAutocomplete() {
  const wrapper = document.querySelector('[data-specialization]');
  if (!wrapper) return;

  const specialization = wrapper.dataset.specialization;
  const suggestions = SPECIALTY_SUGGESTIONS[specialization] || SPECIALTY_SUGGESTIONS['General Physician'];

  // Build shared datalists once
  const medList = document.createElement('datalist');
  medList.id = 'rx-medicine-suggestions';
  suggestions.medicines.forEach((m) => {
    const opt = document.createElement('option');
    opt.value = m;
    medList.appendChild(opt);
  });
  document.body.appendChild(medList);

  const diagList = document.createElement('datalist');
  diagList.id = 'rx-diagnosis-suggestions';
  suggestions.diagnoses.forEach((d) => {
    const opt = document.createElement('option');
    opt.value = d;
    diagList.appendChild(opt);
  });
  document.body.appendChild(diagList);

  // Wire up every diagnosis/medicines input on the page to use these datalists
  document.querySelectorAll('input[name="medicines"]').forEach((el) => el.setAttribute('list', 'rx-medicine-suggestions'));
  document.querySelectorAll('input[name="diagnosis"]').forEach((el) => el.setAttribute('list', 'rx-diagnosis-suggestions'));
}

// ---------------- Flash messages ----------------
function initFlashAutoHide() {
  const alerts = document.querySelectorAll('.alert');
  alerts.forEach((el) => {
    setTimeout(() => {
      el.style.transition = 'opacity 0.4s ease';
      el.style.opacity = '0';
      setTimeout(() => el.remove(), 400);
    }, 4500);
  });
}

// ---------------- Scroll-in animations (professional polish) ----------------
function initScrollAnimations() {
  const targets = document.querySelectorAll(
    '.card, .doctor-card, .stat-card, .stat-item, .hero-card, .doctor-preview-card, .review-card, .chart-card'
  );
  if (!('IntersectionObserver' in window) || targets.length === 0) return;

  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry, i) => {
        if (entry.isIntersecting) {
          setTimeout(() => entry.target.classList.add('in-view'), i * 40);
          observer.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.1 }
  );

  targets.forEach((el) => {
    el.classList.add('will-animate');
    observer.observe(el);
  });
}

// ---------------- Feature 14: Real-time notifications ----------------
function initNotifications() {
  const bell = document.getElementById('notifBell');
  if (!bell || !window.CURRENT_USER_ID) return;

  const dropdown = document.getElementById('notifDropdown');
  const badge = document.getElementById('notifBadge');
  const list = document.getElementById('notifList');

  const renderList = (items) => {
    if (!items || items.length === 0) {
      list.innerHTML = '<p class="notif-empty">No notifications yet</p>';
      return;
    }
    list.innerHTML = items
      .map(
        (n) => `
        <a href="${n.link || '#'}" class="notif-item ${n.is_read ? '' : 'notif-unread'}">
          <p>${escapeHtml(n.message)}</p>
          <span class="notif-time">${timeAgo(n.created_at)}</span>
        </a>`
      )
      .join('');
  };

  const setBadge = (count) => {
    if (count > 0) {
      badge.textContent = count > 9 ? '9+' : count;
      badge.style.display = 'inline-flex';
    } else {
      badge.style.display = 'none';
    }
  };

  const loadNotifications = () => {
    fetch('/notifications')
      .then((r) => r.json())
      .then((data) => {
        renderList(data.notifications);
        setBadge(data.unreadCount);
      })
      .catch(() => {});
  };

  loadNotifications();

  bell.addEventListener('click', () => {
    dropdown.classList.toggle('open');
    if (dropdown.classList.contains('open')) {
      fetch('/notifications/mark-read', { method: 'POST' }).then(() => setBadge(0));
    }
  });

  document.addEventListener('click', (e) => {
    if (!bell.contains(e.target) && !dropdown.contains(e.target)) {
      dropdown.classList.remove('open');
    }
  });

  // Live push via Socket.io
  if (typeof io === 'function') {
    const socket = io();
    socket.emit('register', window.CURRENT_USER_ID);
    socket.on('notification', (n) => {
      setBadge((parseInt(badge.textContent, 10) || 0) + 1);
      const empty = list.querySelector('.notif-empty');
      if (empty) empty.remove();
      const item = document.createElement('a');
      item.href = n.link || '#';
      item.className = 'notif-item notif-unread notif-flash';
      item.innerHTML = `<p>${escapeHtml(n.message)}</p><span class="notif-time">just now</span>`;
      list.prepend(item);
    });
  }
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

function timeAgo(dateStr) {
  const seconds = Math.floor((new Date() - new Date(dateStr)) / 1000);
  if (seconds < 60) return 'just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

// ---------------- Feature 10: Star rating input widget ----------------
function initStarRatingWidgets() {
  document.querySelectorAll('.star-input').forEach((widget) => {
    const stars = widget.querySelectorAll('.star');
    const hiddenInput = widget.parentElement.querySelector('input[name="rating"]');

    const setStars = (value) => {
      stars.forEach((s, i) => {
        s.classList.toggle('star-filled', i < value);
      });
    };

    stars.forEach((star, index) => {
      star.addEventListener('click', () => {
        hiddenInput.value = index + 1;
        setStars(index + 1);
      });
      star.addEventListener('mouseenter', () => setStars(index + 1));
    });

    widget.addEventListener('mouseleave', () => setStars(parseInt(hiddenInput.value, 10) || 0));
  });
}
