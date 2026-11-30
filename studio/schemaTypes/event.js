import {validLink} from './validLink'

export default {
  name: 'event',
  title: 'Représentation à venir',
  type: 'document',
  fields: [
    {
      name: 'title',
      title: 'Titre',
      type: 'string',
      validation: (Rule) => Rule.required(),
    },
    {
      name: 'description',
      title: 'Description',
      type: 'text',
      rows: 2,
    },
    {
      name: 'jourMois',
      title: 'Jour et mois',
      type: 'string',
      description: 'Format libre affiché tel quel sur le site, ex : "19 nov" ou "03 dec."',
      validation: (Rule) => Rule.required(),
    },
    {
      name: 'date',
      title: 'Date et heure exactes',
      type: 'datetime',
      description:
        'Facultatif mais conseillé : la représentation disparaît alors toute seule du site le lendemain, et Google peut la montrer si elle est ouverte au public. Le texte « Jour et mois » reste celui affiché.',
      options: {dateFormat: 'DD/MM/YYYY', timeFormat: 'HH:mm', timeStep: 15},
    },
    {
      name: 'ouvertAuPublic',
      title: 'Ouverte au public',
      type: 'boolean',
      initialValue: false,
      description:
        'Cocher seulement si tout le monde peut venir (pas une séance réservée à un RPE ou une crèche). Sert aux résultats « événements » de Google.',
    },
    {
      name: 'lieu',
      title: 'Lieu',
      type: 'string',
    },
    {
      name: 'heure',
      title: 'Heure',
      type: 'string',
      description: 'Ex : "10h" ou "9h30"',
    },
    {
      name: 'link',
      title: 'Page du spectacle liée',
      type: 'string',
      description: 'Nom du fichier .html vers lequel pointe le bouton "voir details" (ex : "oemm.html").',
      // Le site n'accepte que ces formes (voir safeHref dans script.js).
      validation: (Rule) => Rule.custom(validLink),
    },
    {
      name: 'order',
      title: "Ordre d'affichage",
      type: 'number',
      description: 'Les événements sont affichés du plus petit au plus grand numéro.',
    },
  ],
  orderings: [
    {
      title: "Ordre d'affichage",
      name: 'orderAsc',
      by: [{field: 'order', direction: 'asc'}],
    },
  ],
  preview: {
    select: {title: 'title', subtitle: 'jourMois'},
  },
}
