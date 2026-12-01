import { defineCollection, z } from 'astro:content';

const costBreakdownSchema = z.object({
	baseRate: z.string(),
	inclusions: z.string(),
	additionalCosts: z.string(),
	source: z.string(),
	sourceUrl: z.string().optional().nullable(),
}).optional().nullable();

const blog = defineCollection({
	type: 'content',
	schema: z.object({
		title: z.string(),
		date: z.string().or(z.date()),
		author: z.string().default('KAROONG Editorial Desk'),
		featured_image: z.string().optional().nullable(),
		ogImage: z.string().optional().nullable(),
		tags: z.array(z.string()).default([]),
		description: z.string().optional(),
		draft: z.boolean().optional().default(false),
		costBreakdown: costBreakdownSchema,
	}),
});

export const collections = { blog };
