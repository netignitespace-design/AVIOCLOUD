import { Testimonial } from '../types';

/**
 * CLIENT TESTIMONIALS DATA SOURCE
 * 
 * DEVELOPMENT NOTE:
 * These entries serve as mock demonstration testimonials during product development
 * and design verification. Real client reviews will replace this collection prior
 * to production release without requiring changes to the TestimonialsCarousel component.
 * No star ratings, fabricated badges, or invented profile photos are included.
 */
export const TESTIMONIALS: Testimonial[] = [
  {
    id: 'testimonial-1',
    name: 'James M.',
    initials: 'JM',
    role: 'Small Business Owner',
    quote:
      'The whole process was smooth from start to finish. Our new website looks professional, works beautifully on mobile, and gives our business a much stronger online presence.',
  },
  {
    id: 'testimonial-2',
    name: 'Sarah N.',
    initials: 'SN',
    role: 'Entrepreneur',
    quote:
      'I wanted a clean, modern website without the technical headaches. AVIO CLOUD made the experience simple and helped bring the vision for my business to life.',
  },
  {
    id: 'testimonial-3',
    name: 'Daniel T.',
    initials: 'DT',
    role: 'Business Owner',
    quote:
      'Knowing that my website is being looked after gives me peace of mind. Communication is clear, support is straightforward, and I can focus more on running my business.',
  },
  {
    id: 'testimonial-4',
    name: 'Lerato K.',
    initials: 'LK',
    role: 'Managing Director',
    quote:
      'The turnaround time was impressive and the final design perfectly matches our brand aesthetic. Routine updates are handled effortlessly.',
  },
  {
    id: 'testimonial-5',
    name: 'David V.',
    initials: 'DV',
    role: 'Practice Principal',
    quote:
      'Reliable hosting, quick support turnarounds, and zero downtime. Exactly the level of dependable digital infrastructure our firm requires.',
  },
];

