import { router } from "expo-router";

import { FormButton } from "@/compliance/form-button";

type ReportIncidentButtonProps = {
  // La orden en curso: el formulario la abre ya elegida.
  orderId?: string;
};

// El acceso al formulario desde Home y desde la orden en curso.
export function ReportIncidentButton({
  orderId,
}: ReportIncidentButtonProps): React.JSX.Element {
  return (
    <FormButton
      label="Report incident"
      onPress={() =>
        router.push(
          orderId === undefined
            ? "/incidents/new"
            : `/incidents/new?orderId=${orderId}`,
        )
      }
    />
  );
}
