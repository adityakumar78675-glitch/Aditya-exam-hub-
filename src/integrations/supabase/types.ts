export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      ai_conversations: {
        Row: {
          created_at: string
          id: string
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          title?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      ai_messages: {
        Row: {
          content: string
          conversation_id: string
          created_at: string
          id: string
          role: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          content: string
          conversation_id: string
          created_at?: string
          id?: string
          role: string
          user_id: string
        }
        Update: {
          content?: string
          conversation_id?: string
          created_at?: string
          id?: string
          role?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "ai_conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_ppt_themes: {
        Row: {
          settings: NonNullable<Json>
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          settings: NonNullable<Json>
          updated_at?: string
          user_id: string
        }
        Update: {
          settings?: NonNullable<Json>
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      ai_presentations: {
        Row: {
          class_level: string | null
          created_at: string
          download_count: number
          downloaded_at: string | null
          error_message: string | null
          generation_status: string
          id: string
          language: string
          pptx_path: string | null
          slide_count: number
          slides: NonNullable<Json>
          source_data: Json | null
          source_mode: string
          source_name: string | null
          source_path: string | null
          status: string
          subject: string | null
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          class_level?: string | null
          created_at?: string
          download_count?: number
          downloaded_at?: string | null
          error_message?: string | null
          generation_status?: string
          id?: string
          language?: string
          pptx_path?: string | null
          slide_count?: number
          slides?: NonNullable<Json>
          source_data?: Json | null
          source_mode: string
          source_name?: string | null
          source_path?: string | null
          status?: string
          subject?: string | null
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          class_level?: string | null
          created_at?: string
          download_count?: number
          downloaded_at?: string | null
          error_message?: string | null
          generation_status?: string
          id?: string
          language?: string
          pptx_path?: string | null
          slide_count?: number
          slides?: NonNullable<Json>
          source_data?: Json | null
          source_mode?: string
          source_name?: string | null
          source_path?: string | null
          status?: string
          subject?: string | null
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      batches: {
        Row: {
          class_level: string
          created_at: string
          description: string | null
          discount_price: number | null
          enrollment_open: boolean
          id: string
          mentors: string | null
          price: number
          subjects: string[]
          thumbnail_url: string | null
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          class_level: string
          created_at?: string
          description?: string | null
          discount_price?: number | null
          enrollment_open?: boolean
          id?: string
          mentors?: string | null
          price?: number
          subjects?: string[]
          thumbnail_url?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          class_level?: string
          created_at?: string
          description?: string | null
          discount_price?: number | null
          enrollment_open?: boolean
          id?: string
          mentors?: string | null
          price?: number
          subjects?: string[]
          thumbnail_url?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      chapters: {
        Row: {
          created_at: string
          id: string
          sort_order: number
          subject_id: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          sort_order?: number
          subject_id: string
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          sort_order?: number
          subject_id?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "chapters_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "subjects"
            referencedColumns: ["id"]
          },
        ]
      }
      communities: {
        Row: {
          batch_id: string | null
          created_at: string
          created_by: string | null
          description: string | null
          icon: string | null
          id: string
          is_active: boolean
          name: string
          rules: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          batch_id?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          icon?: string | null
          id?: string
          is_active?: boolean
          name: string
          rules?: string | null
          updated_at?: string
        }
        Update: {
          batch_id?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          icon?: string | null
          id?: string
          is_active?: boolean
          name?: string
          rules?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "communities_batch_id_fkey"
            columns: ["batch_id"]
            isOneToOne: false
            referencedRelation: "batches"
            referencedColumns: ["id"]
          },
        ]
      }
      community_members: {
        Row: {
          community_id: string
          id: string
          joined_at: string
          role: string
          status: string
          student_id: string
        }
        ComputedFields: never
        Insert: {
          community_id: string
          id?: string
          joined_at?: string
          role?: string
          status?: string
          student_id: string
        }
        Update: {
          community_id?: string
          id?: string
          joined_at?: string
          role?: string
          status?: string
          student_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "community_members_community_id_fkey"
            columns: ["community_id"]
            isOneToOne: false
            referencedRelation: "communities"
            referencedColumns: ["id"]
          },
        ]
      }
      community_messages: {
        Row: {
          attachment_name: string | null
          attachment_type: string | null
          attachment_url: string | null
          community_id: string
          created_at: string
          deleted_at: string | null
          edited_at: string | null
          id: string
          message: string
          pinned: boolean
          reply_to_id: string | null
          student_id: string
          student_name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attachment_name?: string | null
          attachment_type?: string | null
          attachment_url?: string | null
          community_id: string
          created_at?: string
          deleted_at?: string | null
          edited_at?: string | null
          id?: string
          message: string
          pinned?: boolean
          reply_to_id?: string | null
          student_id: string
          student_name: string
          updated_at?: string
        }
        Update: {
          attachment_name?: string | null
          attachment_type?: string | null
          attachment_url?: string | null
          community_id?: string
          created_at?: string
          deleted_at?: string | null
          edited_at?: string | null
          id?: string
          message?: string
          pinned?: boolean
          reply_to_id?: string | null
          student_id?: string
          student_name?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "community_messages_community_id_fkey"
            columns: ["community_id"]
            isOneToOne: false
            referencedRelation: "communities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "community_messages_reply_to_id_fkey"
            columns: ["reply_to_id"]
            isOneToOne: false
            referencedRelation: "community_messages"
            referencedColumns: ["id"]
          },
        ]
      }
      enrollments: {
        Row: {
          batch_id: string
          enrolled_at: string
          id: string
          progress_percent: number
          student_id: string
        }
        ComputedFields: never
        Insert: {
          batch_id: string
          enrolled_at?: string
          id?: string
          progress_percent?: number
          student_id: string
        }
        Update: {
          batch_id?: string
          enrolled_at?: string
          id?: string
          progress_percent?: number
          student_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "enrollments_batch_id_fkey"
            columns: ["batch_id"]
            isOneToOne: false
            referencedRelation: "batches"
            referencedColumns: ["id"]
          },
        ]
      }
      extra_notes: {
        Row: {
          batch_id: string
          book_author: string | null
          book_isbn: string | null
          book_publisher: string | null
          category: string
          chapter_id: string | null
          cover_source: string | null
          cover_url: string | null
          created_at: string
          description: string | null
          download_count: number
          file_name: string | null
          file_size: number | null
          file_type: string | null
          id: string
          pdf_url: string
          sort_order: number
          storage_path: string | null
          subject_id: string | null
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          batch_id: string
          book_author?: string | null
          book_isbn?: string | null
          book_publisher?: string | null
          category?: string
          chapter_id?: string | null
          cover_source?: string | null
          cover_url?: string | null
          created_at?: string
          description?: string | null
          download_count?: number
          file_name?: string | null
          file_size?: number | null
          file_type?: string | null
          id?: string
          pdf_url: string
          sort_order?: number
          storage_path?: string | null
          subject_id?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          batch_id?: string
          book_author?: string | null
          book_isbn?: string | null
          book_publisher?: string | null
          category?: string
          chapter_id?: string | null
          cover_source?: string | null
          cover_url?: string | null
          created_at?: string
          description?: string | null
          download_count?: number
          file_name?: string | null
          file_size?: number | null
          file_type?: string | null
          id?: string
          pdf_url?: string
          sort_order?: number
          storage_path?: string | null
          subject_id?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "extra_notes_batch_id_fkey"
            columns: ["batch_id"]
            isOneToOne: false
            referencedRelation: "batches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "extra_notes_chapter_id_fkey"
            columns: ["chapter_id"]
            isOneToOne: false
            referencedRelation: "chapters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "extra_notes_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "subjects"
            referencedColumns: ["id"]
          },
        ]
      }
      homepage_banners: {
        Row: {
          button_text: string | null
          created_at: string
          id: string
          image_url: string | null
          is_active: boolean
          redirect_url: string | null
          sort_order: number
          subtitle: string | null
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          button_text?: string | null
          created_at?: string
          id?: string
          image_url?: string | null
          is_active?: boolean
          redirect_url?: string | null
          sort_order?: number
          subtitle?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          button_text?: string | null
          created_at?: string
          id?: string
          image_url?: string | null
          is_active?: boolean
          redirect_url?: string | null
          sort_order?: number
          subtitle?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      lecture_progress: {
        Row: {
          completed: boolean
          id: string
          lecture_id: string
          position_seconds: number
          student_id: string
          updated_at: string
          watch_percent: number
        }
        ComputedFields: never
        Insert: {
          completed?: boolean
          id?: string
          lecture_id: string
          position_seconds?: number
          student_id: string
          updated_at?: string
          watch_percent?: number
        }
        Update: {
          completed?: boolean
          id?: string
          lecture_id?: string
          position_seconds?: number
          student_id?: string
          updated_at?: string
          watch_percent?: number
        }
        Relationships: [
          {
            foreignKeyName: "lecture_progress_lecture_id_fkey"
            columns: ["lecture_id"]
            isOneToOne: false
            referencedRelation: "lectures"
            referencedColumns: ["id"]
          },
        ]
      }
      lectures: {
        Row: {
          batch_id: string
          chapter_id: string | null
          created_at: string
          description: string | null
          duration_minutes: number | null
          duration_seconds: number | null
          file_size: number | null
          id: string
          is_free: boolean
          is_live: boolean
          order_index: number
          scheduled_at: string | null
          status: string
          subject_id: string | null
          tags: string[]
          teacher: string | null
          thumbnail_storage_path: string | null
          thumbnail_url: string | null
          title: string
          updated_at: string
          uploaded_by: string | null
          video_storage_path: string | null
          video_url: string | null
        }
        ComputedFields: never
        Insert: {
          batch_id: string
          chapter_id?: string | null
          created_at?: string
          description?: string | null
          duration_minutes?: number | null
          duration_seconds?: number | null
          file_size?: number | null
          id?: string
          is_free?: boolean
          is_live?: boolean
          order_index?: number
          scheduled_at?: string | null
          status?: string
          subject_id?: string | null
          tags?: string[]
          teacher?: string | null
          thumbnail_storage_path?: string | null
          thumbnail_url?: string | null
          title: string
          updated_at?: string
          uploaded_by?: string | null
          video_storage_path?: string | null
          video_url?: string | null
        }
        Update: {
          batch_id?: string
          chapter_id?: string | null
          created_at?: string
          description?: string | null
          duration_minutes?: number | null
          duration_seconds?: number | null
          file_size?: number | null
          id?: string
          is_free?: boolean
          is_live?: boolean
          order_index?: number
          scheduled_at?: string | null
          status?: string
          subject_id?: string | null
          tags?: string[]
          teacher?: string | null
          thumbnail_storage_path?: string | null
          thumbnail_url?: string | null
          title?: string
          updated_at?: string
          uploaded_by?: string | null
          video_storage_path?: string | null
          video_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "lectures_batch_id_fkey"
            columns: ["batch_id"]
            isOneToOne: false
            referencedRelation: "batches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lectures_chapter_id_fkey"
            columns: ["chapter_id"]
            isOneToOne: false
            referencedRelation: "chapters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lectures_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "subjects"
            referencedColumns: ["id"]
          },
        ]
      }
      live_classes: {
        Row: {
          batch_id: string
          created_at: string
          ended_at: string | null
          id: string
          scheduled_at: string | null
          started_at: string | null
          status: string
          stream_url: string | null
          subject: string | null
          teacher: string | null
          thumbnail_url: string | null
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          batch_id: string
          created_at?: string
          ended_at?: string | null
          id?: string
          scheduled_at?: string | null
          started_at?: string | null
          status?: string
          stream_url?: string | null
          subject?: string | null
          teacher?: string | null
          thumbnail_url?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          batch_id?: string
          created_at?: string
          ended_at?: string | null
          id?: string
          scheduled_at?: string | null
          started_at?: string | null
          status?: string
          stream_url?: string | null
          subject?: string | null
          teacher?: string | null
          thumbnail_url?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      materials: {
        Row: {
          created_at: string
          file_type: string
          file_url: string
          id: string
          lecture_id: string
          title: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          file_type?: string
          file_url: string
          id?: string
          lecture_id: string
          title: string
        }
        Update: {
          created_at?: string
          file_type?: string
          file_url?: string
          id?: string
          lecture_id?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "materials_lecture_id_fkey"
            columns: ["lecture_id"]
            isOneToOne: false
            referencedRelation: "lectures"
            referencedColumns: ["id"]
          },
        ]
      }
      movie_genres: {
        Row: {
          created_at: string
          id: string
          name: string
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name: string
          sort_order?: number
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          sort_order?: number
        }
        Relationships: []
      }
      movie_progress: {
        Row: {
          completed: boolean
          created_at: string
          duration_seconds: number | null
          id: string
          movie_id: string
          playback_position: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          completed?: boolean
          created_at?: string
          duration_seconds?: number | null
          id?: string
          movie_id: string
          playback_position?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          completed?: boolean
          created_at?: string
          duration_seconds?: number | null
          id?: string
          movie_id?: string
          playback_position?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "movie_progress_movie_id_fkey"
            columns: ["movie_id"]
            isOneToOne: false
            referencedRelation: "movies"
            referencedColumns: ["id"]
          },
        ]
      }
      movie_watchlist: {
        Row: {
          created_at: string
          id: string
          movie_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          movie_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          movie_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "movie_watchlist_movie_id_fkey"
            columns: ["movie_id"]
            isOneToOne: false
            referencedRelation: "movies"
            referencedColumns: ["id"]
          },
        ]
      }
      movies: {
        Row: {
          content_rating: string | null
          created_at: string
          description: string | null
          duration_minutes: number | null
          featured: boolean
          file_size: number | null
          file_type: string | null
          genres: string[]
          id: string
          language: string | null
          poster_path: string | null
          poster_url: string | null
          published: boolean
          release_year: number | null
          title: string
          trailer_url: string | null
          trending: boolean
          updated_at: string
          uploaded_by: string | null
          video_path: string | null
          video_url: string | null
        }
        ComputedFields: never
        Insert: {
          content_rating?: string | null
          created_at?: string
          description?: string | null
          duration_minutes?: number | null
          featured?: boolean
          file_size?: number | null
          file_type?: string | null
          genres?: string[]
          id?: string
          language?: string | null
          poster_path?: string | null
          poster_url?: string | null
          published?: boolean
          release_year?: number | null
          title: string
          trailer_url?: string | null
          trending?: boolean
          updated_at?: string
          uploaded_by?: string | null
          video_path?: string | null
          video_url?: string | null
        }
        Update: {
          content_rating?: string | null
          created_at?: string
          description?: string | null
          duration_minutes?: number | null
          featured?: boolean
          file_size?: number | null
          file_type?: string | null
          genres?: string[]
          id?: string
          language?: string | null
          poster_path?: string | null
          poster_url?: string | null
          published?: boolean
          release_year?: number | null
          title?: string
          trailer_url?: string | null
          trending?: boolean
          updated_at?: string
          uploaded_by?: string | null
          video_path?: string | null
          video_url?: string | null
        }
        Relationships: []
      }
      notification_recipients: {
        Row: {
          created_at: string
          deleted_at: string | null
          id: string
          notification_id: string
          read_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          deleted_at?: string | null
          id?: string
          notification_id: string
          read_at?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          deleted_at?: string | null
          id?: string
          notification_id?: string
          read_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notification_recipients_notification_id_fkey"
            columns: ["notification_id"]
            isOneToOne: false
            referencedRelation: "notifications"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          batch_id: string | null
          body: string
          button_text: string | null
          class_level: string | null
          created_at: string
          created_by: string
          id: string
          image_url: string | null
          redirect_url: string | null
          target_type: Database["public"]["Enums"]["notification_target"]
          target_user_id: string | null
          title: string
          type: Database["public"]["Enums"]["notification_type"]
        }
        ComputedFields: never
        Insert: {
          batch_id?: string | null
          body: string
          button_text?: string | null
          class_level?: string | null
          created_at?: string
          created_by: string
          id?: string
          image_url?: string | null
          redirect_url?: string | null
          target_type?: Database["public"]["Enums"]["notification_target"]
          target_user_id?: string | null
          title: string
          type?: Database["public"]["Enums"]["notification_type"]
        }
        Update: {
          batch_id?: string | null
          body?: string
          button_text?: string | null
          class_level?: string | null
          created_at?: string
          created_by?: string
          id?: string
          image_url?: string | null
          redirect_url?: string | null
          target_type?: Database["public"]["Enums"]["notification_target"]
          target_user_id?: string | null
          title?: string
          type?: Database["public"]["Enums"]["notification_type"]
        }
        Relationships: [
          {
            foreignKeyName: "notifications_batch_id_fkey"
            columns: ["batch_id"]
            isOneToOne: false
            referencedRelation: "batches"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          blocked: boolean
          class_level: string | null
          community_blocked: boolean
          created_at: string
          full_name: string
          id: string
          phone: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          blocked?: boolean
          class_level?: string | null
          community_blocked?: boolean
          created_at?: string
          full_name?: string
          id: string
          phone?: string | null
          updated_at?: string
        }
        Update: {
          blocked?: boolean
          class_level?: string | null
          community_blocked?: boolean
          created_at?: string
          full_name?: string
          id?: string
          phone?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      push_subscriptions: {
        Row: {
          auth: string
          created_at: string
          endpoint: string
          id: string
          p256dh: string
          updated_at: string
          user_agent: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          auth: string
          created_at?: string
          endpoint: string
          id?: string
          p256dh: string
          updated_at?: string
          user_agent?: string | null
          user_id: string
        }
        Update: {
          auth?: string
          created_at?: string
          endpoint?: string
          id?: string
          p256dh?: string
          updated_at?: string
          user_agent?: string | null
          user_id?: string
        }
        Relationships: []
      }
      subjects: {
        Row: {
          batch_id: string
          created_at: string
          icon: string | null
          id: string
          name: string
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          batch_id: string
          created_at?: string
          icon?: string | null
          id?: string
          name: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          batch_id?: string
          created_at?: string
          icon?: string | null
          id?: string
          name?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "subjects_batch_id_fkey"
            columns: ["batch_id"]
            isOneToOne: false
            referencedRelation: "batches"
            referencedColumns: ["id"]
          },
        ]
      }
      test_attempts: {
        Row: {
          answers: NonNullable<Json>
          attempt_number: number
          checked: NonNullable<Json>
          correct_count: number | null
          created_at: string
          expires_at: string
          id: string
          incorrect_count: number | null
          marked: NonNullable<Json>
          question_order: string[]
          score: number | null
          started_at: string
          student_id: string
          submitted_at: string | null
          test_id: string
          time_taken_seconds: number | null
          total_marks: number | null
          unattempted_count: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          answers?: NonNullable<Json>
          attempt_number?: number
          checked?: NonNullable<Json>
          correct_count?: number | null
          created_at?: string
          expires_at: string
          id?: string
          incorrect_count?: number | null
          marked?: NonNullable<Json>
          question_order?: string[]
          score?: number | null
          started_at?: string
          student_id: string
          submitted_at?: string | null
          test_id: string
          time_taken_seconds?: number | null
          total_marks?: number | null
          unattempted_count?: number | null
          updated_at?: string
        }
        Update: {
          answers?: NonNullable<Json>
          attempt_number?: number
          checked?: NonNullable<Json>
          correct_count?: number | null
          created_at?: string
          expires_at?: string
          id?: string
          incorrect_count?: number | null
          marked?: NonNullable<Json>
          question_order?: string[]
          score?: number | null
          started_at?: string
          student_id?: string
          submitted_at?: string | null
          test_id?: string
          time_taken_seconds?: number | null
          total_marks?: number | null
          unattempted_count?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "test_attempts_test_id_fkey"
            columns: ["test_id"]
            isOneToOne: false
            referencedRelation: "tests"
            referencedColumns: ["id"]
          },
        ]
      }
      test_questions: {
        Row: {
          correct_bool: boolean | null
          correct_numeric: number | null
          correct_option: number | null
          created_at: string
          id: string
          image_url: string | null
          imported_at: string | null
          imported_by: string | null
          negative_marks: number | null
          options_en: NonNullable<Json>
          options_hi: NonNullable<Json>
          order_index: number
          positive_marks: number | null
          question_en: string
          question_hi: string | null
          solution_en: string | null
          solution_hi: string | null
          source_type: string | null
          test_id: string
          type: Database["public"]["Enums"]["question_type"]
          updated_at: string
          youtube_title: string | null
          youtube_url: string | null
          youtube_video_id: string | null
        }
        ComputedFields: never
        Insert: {
          correct_bool?: boolean | null
          correct_numeric?: number | null
          correct_option?: number | null
          created_at?: string
          id?: string
          image_url?: string | null
          imported_at?: string | null
          imported_by?: string | null
          negative_marks?: number | null
          options_en?: NonNullable<Json>
          options_hi?: NonNullable<Json>
          order_index?: number
          positive_marks?: number | null
          question_en: string
          question_hi?: string | null
          solution_en?: string | null
          solution_hi?: string | null
          source_type?: string | null
          test_id: string
          type?: Database["public"]["Enums"]["question_type"]
          updated_at?: string
          youtube_title?: string | null
          youtube_url?: string | null
          youtube_video_id?: string | null
        }
        Update: {
          correct_bool?: boolean | null
          correct_numeric?: number | null
          correct_option?: number | null
          created_at?: string
          id?: string
          image_url?: string | null
          imported_at?: string | null
          imported_by?: string | null
          negative_marks?: number | null
          options_en?: NonNullable<Json>
          options_hi?: NonNullable<Json>
          order_index?: number
          positive_marks?: number | null
          question_en?: string
          question_hi?: string | null
          solution_en?: string | null
          solution_hi?: string | null
          source_type?: string | null
          test_id?: string
          type?: Database["public"]["Enums"]["question_type"]
          updated_at?: string
          youtube_title?: string | null
          youtube_url?: string | null
          youtube_video_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "test_questions_test_id_fkey"
            columns: ["test_id"]
            isOneToOne: false
            referencedRelation: "tests"
            referencedColumns: ["id"]
          },
        ]
      }
      tests: {
        Row: {
          allow_reattempts: boolean
          allow_show_answer: boolean
          batch_id: string | null
          created_at: string
          duration_minutes: number
          end_at: string | null
          id: string
          instructions: string | null
          is_published: boolean
          languages: string[]
          leaderboard_enabled: boolean
          max_attempts: number | null
          negative_marks: number
          positive_marks: number
          practice_mode: boolean
          randomize_options: boolean
          randomize_questions: boolean
          ranking_mode: string
          show_solutions: boolean
          start_at: string | null
          subject: string | null
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          allow_reattempts?: boolean
          allow_show_answer?: boolean
          batch_id?: string | null
          created_at?: string
          duration_minutes?: number
          end_at?: string | null
          id?: string
          instructions?: string | null
          is_published?: boolean
          languages?: string[]
          leaderboard_enabled?: boolean
          max_attempts?: number | null
          negative_marks?: number
          positive_marks?: number
          practice_mode?: boolean
          randomize_options?: boolean
          randomize_questions?: boolean
          ranking_mode?: string
          show_solutions?: boolean
          start_at?: string | null
          subject?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          allow_reattempts?: boolean
          allow_show_answer?: boolean
          batch_id?: string | null
          created_at?: string
          duration_minutes?: number
          end_at?: string | null
          id?: string
          instructions?: string | null
          is_published?: boolean
          languages?: string[]
          leaderboard_enabled?: boolean
          max_attempts?: number | null
          negative_marks?: number
          positive_marks?: number
          practice_mode?: boolean
          randomize_options?: boolean
          randomize_questions?: boolean
          ranking_mode?: string
          show_solutions?: boolean
          start_at?: string | null
          subject?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tests_batch_id_fkey"
            columns: ["batch_id"]
            isOneToOne: false
            referencedRelation: "batches"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      can_join_community: {
        Args: { _cid: string; _uid: string }
        Returns: boolean
      }
      get_live_stream_url: { Args: { _class_id: string }; Returns: string }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      increment_note_download: {
        Args: { _note_id: string }
        Returns: undefined
      }
      is_blocked: { Args: { _uid: string }; Returns: boolean }
      is_community_banned: {
        Args: { _cid: string; _uid: string }
        Returns: boolean
      }
      is_community_blocked: { Args: { _uid: string }; Returns: boolean }
      is_community_member: {
        Args: { _cid: string; _uid: string }
        Returns: boolean
      }
    }
    Enums: {
      app_role: "admin" | "student"
      notification_target: "all_students" | "batch" | "class_level" | "user"
      notification_type:
        | "new_lecture"
        | "live_class"
        | "new_pdf"
        | "extra_notes"
        | "community"
        | "master_ji"
        | "test_series"
        | "assignment"
        | "general"
      question_type: "mcq" | "numerical" | "truefalse" | "subjective"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin", "student"],
      notification_target: ["all_students", "batch", "class_level", "user"],
      notification_type: [
        "new_lecture",
        "live_class",
        "new_pdf",
        "extra_notes",
        "community",
        "master_ji",
        "test_series",
        "assignment",
        "general",
      ],
      question_type: ["mcq", "numerical", "truefalse", "subjective"],
    },
  },
} as const
