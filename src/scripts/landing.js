// GSAP Hero Animation
gsap.registerPlugin();

// Hero Title Animation
gsap.to('.title-line-1', {
    opacity: 1,
    y: 0,
    duration: 0.8,
    ease: 'power3.out',
    delay: 0.3
});

gsap.to('.title-line-2', {
    opacity: 1,
    y: 0,
    duration: 0.8,
    ease: 'power3.out',
    delay: 0.6
});

gsap.to('.title-line-3', {
    opacity: 1,
    y: 0,
    duration: 0.8,
    ease: 'power3.out',
    delay: 0.9
});

// Hero Subtitle Animation
gsap.to('.hero-subtitle', {
    opacity: 1,
    y: 0,
    duration: 0.8,
    ease: 'power3.out',
    delay: 1.2
});

// Hero Buttons Animation
gsap.to('.hero-buttons', {
    opacity: 1,
    y: 0,
    duration: 0.8,
    ease: 'power3.out',
    delay: 1.5
});

// Pixel Stars Animation
gsap.to('.pixel-star', {
    opacity: 1,
    duration: 0.5,
    stagger: 0.2,
    delay: 1.8
});

// Burger Menu Toggle
const burgerMenu = document.querySelector('.burger-menu');
const mobileMenu = document.querySelector('.mobile-menu');

burgerMenu.addEventListener('click', () => {
    burgerMenu.classList.toggle('active');
    mobileMenu.classList.toggle('active');
});

// Close mobile menu when clicking on a link
document.querySelectorAll('.mobile-menu a').forEach(link => {
    link.addEventListener('click', () => {
        burgerMenu.classList.remove('active');
        mobileMenu.classList.remove('active');
    });
});

// Level Slider Data
const levels = [
    {
        title: 'LEVEL 1: DIE GRUNDLAGEN',
        description: 'Erwache im Schlafzimmer und lerne die Basics: Array-Zugriff und .length',
        image: `${import.meta.env.BASE_URL}images/landingPageImages/level-1.png`
    },
    {
        title: 'LEVEL 2: DIE KÜCHE',
        description: 'Meistere push(), pop(), shift() und unshift() im dunklen Flur',
        image: `${import.meta.env.BASE_URL}images/landingPageImages/level-2.png`
    },
    {
        title: 'LEVEL 3: DAS BAD',
        description: 'Lerne indexOf() und includes() beim Kochen kennen',
        image: `${import.meta.env.BASE_URL}images/landingPageImages/level-3.png`
    }
];

let currentLevel = 0;

const levelTitle = document.getElementById('level-title');
const levelDescription = document.getElementById('level-description');
const levelImg = document.getElementById('current-level-img');
const dots = document.querySelectorAll('.dot');

function updateLevel(index) {
    currentLevel = index;
    
    // Fade out
    levelImg.style.opacity = '0';
    
    setTimeout(() => {
        levelTitle.textContent = levels[index].title;
        levelDescription.textContent = levels[index].description;
        levelImg.src = levels[index].image;
        
        // Update dots
        dots.forEach((dot, i) => {
            dot.classList.toggle('active', i === index);
        });
        
        // Fade in
        levelImg.style.opacity = '1';
    }, 300);
}

// Slider arrows
document.querySelector('.slider-prev').addEventListener('click', () => {
    currentLevel = (currentLevel - 1 + levels.length) % levels.length;
    updateLevel(currentLevel);
});

document.querySelector('.slider-next').addEventListener('click', () => {
    currentLevel = (currentLevel + 1) % levels.length;
    updateLevel(currentLevel);
});

// Dots navigation
dots.forEach((dot, index) => {
    dot.addEventListener('click', () => {
        updateLevel(index);
    });
});

// Scroll Animation für Features
const observerOptions = {
    threshold: 0.2,
    rootMargin: '0px 0px -100px 0px'
};

const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
        if (entry.isIntersecting) {
            entry.target.classList.add('visible');
        }
    });
}, observerOptions);

document.querySelectorAll('.feature').forEach(feature => {
    observer.observe(feature);
});

// FAQ Toggle
document.querySelectorAll('.faq-question').forEach(question => {
    question.addEventListener('click', () => {
        const item = question.parentElement;
        const wasActive = item.classList.contains('active');
        
        // Close all FAQ items
        document.querySelectorAll('.faq-item').forEach(faq => {
            faq.classList.remove('active');
        });
        
        // Open clicked item if it wasn't active
        if (!wasActive) {
            item.classList.add('active');
        }
    });
});

// Smooth scrolling for navigation links
document.querySelectorAll('a[href^="#"]').forEach(anchor => {
    anchor.addEventListener('click', function(e) {
        e.preventDefault();
        const target = document.querySelector(this.getAttribute('href'));
        if (target) {
            target.scrollIntoView({
                behavior: 'smooth',
                block: 'start'
            });
        }
    });
});

