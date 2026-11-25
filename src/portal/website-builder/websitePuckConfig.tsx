import type { Config } from '@puckeditor/core';

type HeroProps = {
  eyebrow: string;
  title: string;
  description: string;
  buttonLabel: string;
  buttonUrl: string;
};

type TextProps = {
  eyebrow: string;
  title: string;
  body: string;
};

type FeatureGridProps = {
  title: string;
  itemOneTitle: string;
  itemOneBody: string;
  itemTwoTitle: string;
  itemTwoBody: string;
  itemThreeTitle: string;
  itemThreeBody: string;
};

type CallToActionProps = {
  title: string;
  body: string;
  buttonLabel: string;
  buttonUrl: string;
};

type ContactProps = {
  title: string;
  email: string;
  phone: string;
  location: string;
};

export const websitePuckConfig: Config = {
  categories: {
    pageStructure: {
      title: 'Page structure',
      components: ['HeroSection', 'TextSection'],
      defaultExpanded: true,
    },
    conversion: {
      title: 'Conversion',
      components: ['FeatureGrid', 'CallToAction', 'ContactSection'],
      defaultExpanded: true,
    },
  },
  components: {
    HeroSection: {
      label: 'Hero section',
      fields: {
        eyebrow: { type: 'text', label: 'Eyebrow' },
        title: { type: 'textarea', label: 'Main heading' },
        description: { type: 'textarea', label: 'Supporting text' },
        buttonLabel: { type: 'text', label: 'Button label' },
        buttonUrl: { type: 'text', label: 'Button link' },
      },
      defaultProps: {
        eyebrow: 'WELCOME TO YOUR BUSINESS',
        title: 'A better space for your business.',
        description: 'Introduce your business with a clear message that helps the right people take the next step.',
        buttonLabel: 'Get in touch',
        buttonUrl: '#contact',
      } satisfies HeroProps,
      render: ({ eyebrow, title, description, buttonLabel }) => (
        <section className="bg-slate-950 px-8 py-20 text-white sm:px-14 sm:py-28">
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-slate-300">{eyebrow}</p>
          <h1 className="mt-5 max-w-3xl text-4xl font-semibold leading-tight tracking-tight sm:text-6xl">{title}</h1>
          <p className="mt-6 max-w-2xl text-base leading-relaxed text-slate-300">{description}</p>
          <span className="mt-9 inline-flex rounded-full bg-white px-6 py-3 text-sm font-semibold text-slate-950">{buttonLabel}</span>
        </section>
      ),
    },
    TextSection: {
      label: 'Text section',
      fields: {
        eyebrow: { type: 'text', label: 'Eyebrow' },
        title: { type: 'textarea', label: 'Heading' },
        body: { type: 'textarea', label: 'Body text' },
      },
      defaultProps: {
        eyebrow: 'OUR APPROACH',
        title: 'Built around what matters.',
        body: 'Explain what makes your business different. Keep the message focused on the people you serve and the value you provide.',
      } satisfies TextProps,
      render: ({ eyebrow, title, body }) => (
        <section className="mx-auto max-w-5xl px-8 py-16 sm:px-14 sm:py-20">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-400">{eyebrow}</p>
          <h2 className="mt-3 max-w-3xl text-3xl font-semibold tracking-tight text-slate-950 sm:text-4xl">{title}</h2>
          <p className="mt-5 max-w-3xl whitespace-pre-line text-base leading-8 text-slate-600">{body}</p>
        </section>
      ),
    },
    FeatureGrid: {
      label: 'Service cards',
      fields: {
        title: { type: 'text', label: 'Section heading' },
        itemOneTitle: { type: 'text', label: 'Card 1 title' },
        itemOneBody: { type: 'textarea', label: 'Card 1 text' },
        itemTwoTitle: { type: 'text', label: 'Card 2 title' },
        itemTwoBody: { type: 'textarea', label: 'Card 2 text' },
        itemThreeTitle: { type: 'text', label: 'Card 3 title' },
        itemThreeBody: { type: 'textarea', label: 'Card 3 text' },
      },
      defaultProps: {
        title: 'How we can help',
        itemOneTitle: 'Thoughtful service',
        itemOneBody: 'Describe your first core service and the value it creates.',
        itemTwoTitle: 'Clear communication',
        itemTwoBody: 'Explain another way you make the customer experience better.',
        itemThreeTitle: 'Reliable delivery',
        itemThreeBody: 'Show visitors what they can expect when they work with you.',
      } satisfies FeatureGridProps,
      render: (props) => (
        <section className="bg-slate-50 px-8 py-16 sm:px-14 sm:py-20">
          <div className="mx-auto max-w-5xl">
            <h2 className="text-3xl font-semibold tracking-tight text-slate-950">{props.title}</h2>
            <div className="mt-8 grid gap-4 md:grid-cols-3">
              {[
                [props.itemOneTitle, props.itemOneBody],
                [props.itemTwoTitle, props.itemTwoBody],
                [props.itemThreeTitle, props.itemThreeBody],
              ].map(([title, body]) => (
                <article key={title} className="rounded-2xl border border-slate-200 bg-white p-6">
                  <h3 className="text-lg font-semibold text-slate-950">{title}</h3>
                  <p className="mt-3 text-sm leading-7 text-slate-600">{body}</p>
                </article>
              ))}
            </div>
          </div>
        </section>
      ),
    },
    CallToAction: {
      label: 'Call to action',
      fields: {
        title: { type: 'text', label: 'Heading' },
        body: { type: 'textarea', label: 'Supporting text' },
        buttonLabel: { type: 'text', label: 'Button label' },
        buttonUrl: { type: 'text', label: 'Button link' },
      },
      defaultProps: {
        title: 'Ready to take the next step?',
        body: 'Give visitors one clear action to take next.',
        buttonLabel: 'Contact us',
        buttonUrl: '#contact',
      } satisfies CallToActionProps,
      render: ({ title, body, buttonLabel }) => (
        <section className="bg-slate-900 px-8 py-16 text-center text-white sm:px-14">
          <h2 className="text-3xl font-semibold tracking-tight">{title}</h2>
          <p className="mx-auto mt-4 max-w-2xl text-sm leading-7 text-slate-300">{body}</p>
          <span className="mt-7 inline-flex rounded-full bg-white px-6 py-3 text-sm font-semibold text-slate-950">{buttonLabel}</span>
        </section>
      ),
    },
    ContactSection: {
      label: 'Contact details',
      fields: {
        title: { type: 'text', label: 'Heading' },
        email: { type: 'text', label: 'Email address' },
        phone: { type: 'text', label: 'Phone number' },
        location: { type: 'text', label: 'Location' },
      },
      defaultProps: {
        title: 'Let’s start a conversation.',
        email: 'hello@example.com',
        phone: '+27 00 000 0000',
        location: 'Your city',
      } satisfies ContactProps,
      render: ({ title, email, phone, location }) => (
        <section id="contact" className="mx-auto grid max-w-5xl gap-8 px-8 py-16 sm:grid-cols-2 sm:px-14">
          <h2 className="text-3xl font-semibold tracking-tight text-slate-950">{title}</h2>
          <div className="space-y-3 text-sm text-slate-600">
            <p>{email}</p>
            <p>{phone}</p>
            <p>{location}</p>
          </div>
        </section>
      ),
    },
  },
};

export const initialWebsiteData = {
  root: { props: {} },
  content: [
    {
      type: 'HeroSection',
      props: {
        id: 'hero-home',
        eyebrow: 'WELCOME TO YOUR BUSINESS',
        title: 'A better space for your business.',
        description: 'Thoughtful service. Clear communication. Work that moves your business forward.',
        buttonLabel: 'Get in touch',
        buttonUrl: '#contact',
      },
    },
    {
      type: 'TextSection',
      props: {
        id: 'intro-home',
        eyebrow: 'OUR APPROACH',
        title: 'Built around what matters.',
        body: 'Introduce your business, explain what makes it different and help visitors take the next step.',
      },
    },
    {
      type: 'FeatureGrid',
      props: {
        id: 'services-home',
        title: 'What we do',
        itemOneTitle: 'Service one',
        itemOneBody: 'Describe your first service.',
        itemTwoTitle: 'Service two',
        itemTwoBody: 'Describe your second service.',
        itemThreeTitle: 'Service three',
        itemThreeBody: 'Describe your third service.',
      },
    },
    {
      type: 'CallToAction',
      props: {
        id: 'cta-home',
        title: 'Ready to take the next step?',
        body: 'Give visitors one clear action to take next.',
        buttonLabel: 'Contact us',
        buttonUrl: '#contact',
      },
    },
    {
      type: 'ContactSection',
      props: {
        id: 'contact-home',
        title: 'Let’s start a conversation.',
        email: 'hello@example.com',
        phone: '+27 00 000 0000',
        location: 'Your city',
      },
    },
  ],
};
