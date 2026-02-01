'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/hooks/useAuth';
import Sidebar from '@/components/layout/Sidebar';
import apiClient from '@/lib/api';
import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import toast from 'react-hot-toast';

const SUBJECTS = [
  'Anatomy', 'Physiology', 'Biochemistry', 'Pathology', 'Pharmacology',
  'Microbiology', 'Forensic Medicine', 'Community Medicine', 'Medicine',
  'Surgery', 'Obstetrics & Gynecology', 'Pediatrics', 'Ophthalmology',
  'ENT', 'Dermatology', 'Psychiatry', 'Orthopedics', 'Radiology', 'Anesthesia',
];

const SYSTEMS = [
  'CVS', 'Respiratory', 'GIT', 'Hepatobiliary', 'Renal', 'Nervous',
  'Musculoskeletal', 'Endocrine', 'Hematology', 'Reproductive',
  'Integumentary', 'Immunology', 'General',
];

const PRIORITIES = [
  { value: 'critical', label: 'Critical', color: 'text-danger-600' },
  { value: 'high', label: 'High', color: 'text-warning-600' },
  { value: 'medium', label: 'Medium', color: 'text-primary-600' },
  { value: 'low', label: 'Low', color: 'text-surface-500' },
];

export default function NewTopicPage() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const [isSubmitting, setIsSubmitting] = useState(false);
  
  const [formData, setFormData] = useState({
    name: '',
    subject: '',
    system: '',
    priority: 'medium',
    tags: '',
    dueDate: '',
  });

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    
    if (!formData.name || !formData.subject || !formData.system) {
      toast.error('Please fill in all required fields');
      return;
    }

    setIsSubmitting(true);

    try {
      const payload = {
        name: formData.name,
        subject: formData.subject,
        system: formData.system,
        priority: formData.priority,
        tags: formData.tags ? formData.tags.split(',').map(t => t.trim()) : [],
        ...(formData.dueDate ? { dueDate: new Date(formData.dueDate).toISOString() } : {}),
      };

      const res = await apiClient.createTopic(payload);

      if (res.success && res.data) {
        toast.success('Topic created successfully!');
        router.push(`/topics/${res.data.id}`);
      } else {
        toast.error(res.error || 'Failed to create topic');
      }
    } catch (error) {
      toast.error('Failed to create topic');
    } finally {
      setIsSubmitting(false);
    }
  }

  if (loading || !user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-surface-50">
        <div className="animate-pulse">Loading...</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-surface-50 flex">
      <Sidebar />

      <main className="flex-1 p-6 lg:p-8 overflow-auto">
        <div className="max-w-2xl mx-auto">
          {/* Header */}
          <div className="mb-6">
            <Link
              href="/topics"
              className="inline-flex items-center gap-2 text-surface-500 hover:text-surface-700 mb-4"
            >
              <ArrowLeft size={18} />
              Back to Topics
            </Link>
            <h1 className="text-2xl font-bold text-surface-900">New Topic</h1>
            <p className="text-surface-500 mt-1">
              Create a new topic to track your study progress
            </p>
          </div>

          {/* Form */}
          <form onSubmit={handleSubmit} className="card p-6 space-y-6">
            {/* Name */}
            <div>
              <label className="block text-sm font-medium text-surface-700 mb-1.5">
                Topic Name <span className="text-danger-500">*</span>
              </label>
              <input
                type="text"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                className="input"
                placeholder="e.g., Neoplasia, Hemodynamics, ACL Injuries"
                required
              />
            </div>

            {/* Subject & System */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-surface-700 mb-1.5">
                  Subject <span className="text-danger-500">*</span>
                </label>
                <select
                  value={formData.subject}
                  onChange={(e) => setFormData({ ...formData, subject: e.target.value })}
                  className="select"
                  required
                >
                  <option value="">Select subject...</option>
                  {SUBJECTS.map((subject) => (
                    <option key={subject} value={subject}>
                      {subject}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-surface-700 mb-1.5">
                  System <span className="text-danger-500">*</span>
                </label>
                <select
                  value={formData.system}
                  onChange={(e) => setFormData({ ...formData, system: e.target.value })}
                  className="select"
                  required
                >
                  <option value="">Select system...</option>
                  {SYSTEMS.map((system) => (
                    <option key={system} value={system}>
                      {system}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Priority */}
            <div>
              <label className="block text-sm font-medium text-surface-700 mb-1.5">
                Priority
              </label>
              <div className="flex gap-3">
                {PRIORITIES.map((priority) => (
                  <label
                    key={priority.value}
                    className={`
                      flex items-center gap-2 px-4 py-2 rounded-lg border cursor-pointer transition-colors
                      ${formData.priority === priority.value
                        ? 'border-primary-500 bg-primary-50'
                        : 'border-surface-200 hover:bg-surface-50'
                      }
                    `}
                  >
                    <input
                      type="radio"
                      name="priority"
                      value={priority.value}
                      checked={formData.priority === priority.value}
                      onChange={(e) => setFormData({ ...formData, priority: e.target.value })}
                      className="sr-only"
                    />
                    <span className={`text-sm font-medium ${priority.color}`}>
                      {priority.label}
                    </span>
                  </label>
                ))}
              </div>
            </div>

            {/* Tags */}
            <div>
              <label className="block text-sm font-medium text-surface-700 mb-1.5">
                Tags
              </label>
              <input
                type="text"
                value={formData.tags}
                onChange={(e) => setFormData({ ...formData, tags: e.target.value })}
                className="input"
                placeholder="high-yield, repeat-offender, confuser (comma-separated)"
              />
              <p className="text-xs text-surface-500 mt-1">
                Separate multiple tags with commas
              </p>
            </div>

            {/* Due Date */}
            <div>
              <label className="block text-sm font-medium text-surface-700 mb-1.5">
                Due Date (Optional)
              </label>
              <input
                type="date"
                value={formData.dueDate}
                onChange={(e) => setFormData({ ...formData, dueDate: e.target.value })}
                className="input"
              />
            </div>

            {/* Actions */}
            <div className="flex gap-3 pt-4">
              <Link href="/topics" className="btn-secondary btn-md flex-1">
                Cancel
              </Link>
              <button
                type="submit"
                disabled={isSubmitting}
                className="btn-primary btn-md flex-1"
              >
                {isSubmitting ? 'Creating...' : 'Create Topic'}
              </button>
            </div>
          </form>
        </div>
      </main>
    </div>
  );
}
