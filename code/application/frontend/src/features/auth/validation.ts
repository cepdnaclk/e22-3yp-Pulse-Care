import { z } from 'zod';

/**
 * Sri Lankan NIC string pattern: either the legacy 9 digits + V/X format
 * (e.g. `900000001V`) or the 12-digit format (e.g. `195800000001`).
 * Always handled as a string — never coerced to a number.
 */
export const SRI_LANKAN_NIC_PATTERN = /^(?:\d{9}[VvXx]|\d{12})$/;

export const nicFieldSchema = z
  .string()
  .trim()
  .min(1, 'Enter your NIC number.')
  .regex(
    SRI_LANKAN_NIC_PATTERN,
    'Enter a valid NIC format (12 digits, e.g. 195800000001, or 9 digits followed by V or X).',
  );

export const passwordFieldSchema = z
  .string()
  .min(1, 'Enter your password.')
  .min(6, 'Password must be at least 6 characters.');

export const nicLoginSchema = z.object({
  identifier: nicFieldSchema,
  password: passwordFieldSchema,
});

export type NicLoginFormValues = z.infer<typeof nicLoginSchema>;

export const adminLoginSchema = z.object({
  identifier: z
    .string()
    .trim()
    .min(1, 'Enter your administrator email or institutional identifier.'),
  password: passwordFieldSchema,
});

export type AdminLoginFormValues = z.infer<typeof adminLoginSchema>;

export const caregiverActivationSchema = z.object({
  invitationCode: z.string().trim().min(4, 'Enter the synthetic invitation code.'),
  caregiverNic: nicFieldSchema,
  password: z.string().min(8, 'Choose a password with at least 8 characters.'),
});

export type CaregiverActivationFormValues = z.infer<typeof caregiverActivationSchema>;

export const inviteCaregiverSchema = z.object({
  caregiverName: z.string().trim().min(2, 'Enter the caregiver full name.'),
  caregiverNic: nicFieldSchema,
  relationshipDescription: z
    .string()
    .trim()
    .min(2, 'Describe the relationship (e.g. Spouse, Daughter, Son).'),
});

export type InviteCaregiverFormValues = z.infer<typeof inviteCaregiverSchema>;
