/* Testing overlay config for the Card Disputes prototype (the only file edited per prototype). */
window.TOV_CONFIG = {
  prototypeName: 'Card Disputes',
  welcome: {
    title: 'Welcome!',
    body: "Imagine you're a cardholder who found a problem with a card transaction. You have a task to do. Please think aloud as you go.",
  },
  tasks: [
    {
      context:
        'You visited a dentist and paid $400 for treatment. However, the service charge is supposed to be $200, not $400. You called the dentist’s office about it, but they said the problem is not on their side and did not fix the charge. You want to report a problem with this transaction.',
      steps: [
        'Think out loud as you go.',
        'Report a problem with this transaction and submit your report.',
        'Find out where you can follow the status of your report.',
      ],
    },
  ],
};
