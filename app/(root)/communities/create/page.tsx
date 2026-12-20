import CommunityForm from "@/components/forms/CommunityForm";

const CreateCommunityPage = () => {
  return (
    <section>
      <h1 className="head-text text-left">Create Community</h1>

      <p className="mt-2 text-sm text-muted-foreground">
        Build a space where people with shared interests can connect.
      </p>

      <div className="mt-8 max-w-2xl">
        <CommunityForm />
      </div>
    </section>
  );
};

export default CreateCommunityPage;
