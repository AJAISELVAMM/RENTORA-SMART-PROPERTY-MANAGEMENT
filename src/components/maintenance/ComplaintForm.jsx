import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { AlertCircle } from 'lucide-react'
import { maintenanceSchema } from '../../validations'
import { maintenanceCategories, maintenanceLocations, maintenancePriorities } from '../../data/mock/maintenance'
import Select from '../common/Select'
import Input from '../common/Input'
import Textarea from '../common/Textarea'
import MultiImageUploader from '../common/MultiImageUploader'
import Button from '../common/Button'

export default function ComplaintForm({ properties = [], defaultPropertyId, onSubmit, submitting = false }) {
  const [images, setImages] = useState([])
  const [imageError, setImageError] = useState('')
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(maintenanceSchema),
    defaultValues: {
      propertyId: defaultPropertyId || properties[0]?.id || '',
      category: '',
      title: '',
      problemLocation: '',
      description: '',
      priority: 'Medium',
    },
  })

  return (
    <form
      onSubmit={handleSubmit((values) => {
        if (!images.length) {
          setImageError('Upload at least one clear photograph of the actual problem.')
          return
        }
        setImageError('')
        onSubmit?.({
          ...values,
          problemLocation: values.problemLocation,
          images: images.map((image) => image.dataUrl),
          imageFiles: images.map((image) => image.file).filter(Boolean),
        })
      })}
      className="space-y-4"
      noValidate
    >
      <Select label="Property" required error={errors.propertyId?.message} {...register('propertyId')}>
        <option value="">Select property</option>
        {properties.map((property) => (
          <option key={property.id} value={property.id}>{property.title}</option>
        ))}
      </Select>
      <div className="grid gap-4 sm:grid-cols-2">
        <Select label="Maintenance category" required error={errors.category?.message} placeholder="Select category" options={maintenanceCategories} {...register('category')} />
        <Select label="Problem location" required error={errors.problemLocation?.message} placeholder="Where is the issue?" options={maintenanceLocations} {...register('problemLocation')} />
      </div>
      <Select label="Priority" required error={errors.priority?.message} options={maintenancePriorities} {...register('priority')} />
      <Input label="Issue title" required error={errors.title?.message} placeholder="e.g. Kitchen tap is leaking" {...register('title')} />
      <Textarea
        label="Describe the issue"
        required
        rows={4}
        error={errors.description?.message}
        placeholder="Explain what is happening, when it started, and anything the owner should know before sending someone."
        {...register('description')}
      />
      <MultiImageUploader
        value={images}
        onChange={setImages}
        label="Problem photographs (required)"
        max={4}
        hint="JPG or PNG only · 1 required · max 5 MB per image"
      />
      {(imageError || !images.length) ? (
        <p className="field-error">{imageError || 'Upload at least one clear photograph of the actual problem.'}</p>
      ) : null}
      {Object.keys(errors).length ? (
        <p className="flex items-center gap-1.5 rounded-lg bg-danger-soft px-3 py-2 text-[11px] text-danger">
          <AlertCircle className="h-3.5 w-3.5" /> Please fix the highlighted fields.
        </p>
      ) : null}
      <div className="flex justify-end gap-2 pt-1">
        <Button type="submit" loading={submitting}>Submit complaint</Button>
      </div>
      <p className="text-[10px] leading-relaxed text-muted">
        Submitting this request notifies the property owner directly inside Rentora.
      </p>
    </form>
  )
}
